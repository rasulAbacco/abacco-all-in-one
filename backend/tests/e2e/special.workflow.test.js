import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant, login } from '../helpers/api.js';
import { todayIn } from '../../src/shared/utils/dates.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const day = (n) => new Date(Date.parse(`${todayIn('UTC')}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

async function staff(owner, roleKey, label) {
  const role = (await owner.get('/api/v1/roles')).body.data.find((r) => r.key === roleKey);
  const email = `${label}${Date.now()}${Math.floor(Math.random() * 1e6)}@test.abacco`;
  const u = await owner.post('/api/v1/users').send({ name: `${label} User`, email, password: 'Staff!234xy', roleId: role.id, mustChangePassword: false });
  expect(u.status, JSON.stringify(u.body)).toBe(201);
  const c = await login(email, 'Staff!234xy', owner.businessId);
  return { ...c, userId: u.body.data.id };
}

describe('Hotel end-to-end: availability → book → check in → folio → night audit → check out → pay → housekeeping', () => {
  let t; let desk; let hk; let suite; let rsv; let order; let roomId;
  beforeAll(async () => {
    t = await registerTenant('HOTEL');
    desk = await staff(t, 'FRONT_DESK', 'desk');
    hk = await staff(t, 'HOUSEKEEPER', 'hk');
  });

  it('is provisioned with room types and clean rooms', async () => {
    const types = (await t.get('/api/v1/hotel/rooms/types')).body.data;
    expect(types.map((x) => x.name)).toEqual(['Standard Queen', 'Deluxe King', 'Suite']);
    suite = types.find((x) => x.name === 'Suite');
    const board = (await desk.get('/api/v1/hotel/rooms/board')).body.data;
    expect(board.counts.VACANT_CLEAN).toBe(8);
  });

  it('books the last suite and refuses to overbook it', async () => {
    const av = (await desk.get(`/api/v1/hotel/reservations/availability?arrival=${day(0)}&departure=${day(2)}`)).body.data;
    expect(av.find((a) => a.roomTypeId === suite.id).available).toBe(1);
    const r = await desk.post('/api/v1/hotel/reservations').set(idem(desk)).send({ roomTypeId: suite.id, arrival: day(0), departure: day(2), guestName: 'Maya Chen', adults: 2 });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    rsv = r.body.data;
    expect(rsv.rateCents).toBe(29900);
    const again = await desk.post('/api/v1/hotel/reservations').set(idem(desk)).send({ roomTypeId: suite.id, arrival: day(1), departure: day(3), guestName: 'Other' });
    expect(again.status).toBe(422);
    expect(again.body.error.code).toBe('NO_AVAILABILITY');
    const cheap = await desk.post('/api/v1/hotel/reservations').set(idem(desk)).send({ roomTypeId: suite.id, arrival: day(5), departure: day(6), guestName: 'Haggler', rateCents: 100 });
    expect(cheap.status).toBe(409);
    expect(cheap.body.error.code).toBe('OVERRIDE_REQUIRED');
    const tooMany = await desk.post('/api/v1/hotel/reservations').set(idem(desk)).send({ roomTypeId: suite.id, arrival: day(5), departure: day(6), guestName: 'Crowd', adults: 6 });
    expect(tooMany.body.error.code).toBe('OVER_OCCUPANCY');
  });

  it('checks in to a clean room and opens a folio', async () => {
    const r = await desk.post(`/api/v1/hotel/reservations/${rsv.id}/check-in`).send({});
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.room.number).toBe('301');
    roomId = r.body.data.room.id;
    const board = (await desk.get('/api/v1/hotel/rooms/board')).body.data;
    expect(board.rooms.find((x) => x.id === roomId)).toMatchObject({ status: 'OCCUPIED', guest: { guestName: 'Maya Chen' } });
    const dup = await desk.post(`/api/v1/hotel/reservations/${rsv.id}/check-in`).send({});
    expect(dup.body.error.code).toBe('RESERVATION_LOCKED');
  });

  it('posts charges; credits need a manager; night audit posts each night once', async () => {
    expect((await desk.post(`/api/v1/hotel/reservations/${rsv.id}/folio`).set(idem(desk)).send({ kind: 'minibar', description: 'Minibar snacks', amountCents: 600 })).status).toBe(201);
    const credit = await desk.post(`/api/v1/hotel/reservations/${rsv.id}/folio`).set(idem(desk)).send({ kind: 'adjustment', description: 'Goodwill', amountCents: -100 });
    expect(credit.status).toBe(409);
    expect((await t.post(`/api/v1/hotel/reservations/${rsv.id}/folio`).set(idem(t)).send({ kind: 'adjustment', description: 'Goodwill', amountCents: -100 })).status).toBe(201);
    const a1 = await desk.post('/api/v1/hotel/reservations/night-audit').set(idem(desk)).send({ date: day(0) });
    expect(a1.status, JSON.stringify(a1.body)).toBe(200);
    expect(a1.body.data).toMatchObject({ inHouse: 1, posted: 1 });
    const a2 = await desk.post('/api/v1/hotel/reservations/night-audit').set(idem(desk)).send({ date: day(0) });
    expect(a2.body.data.posted).toBe(0);
    const folio = (await desk.get(`/api/v1/hotel/reservations/${rsv.id}/folio`)).body.data;
    expect(folio.balanceCents).toBe(29900 + 600 - 100);
  });

  it('early check-out bills nights stayed as a sale, frees the room for housekeeping; payment settles the folio', async () => {
    const r = await desk.post(`/api/v1/hotel/reservations/${rsv.id}/check-out`).set(idem(desk)).send({});
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    order = r.body.data.order;
    expect(order.subtotalCents).toBe(29900 + 600);
    expect(order.billDiscountCents).toBe(100);
    const pay = await desk.post(`/api/v1/orders/${order.id}/payments`).set(idem(desk)).send({ payments: [{ method: 'CARD', amountCents: order.totalCents }] });
    expect(pay.status, JSON.stringify(pay.body)).toBe(200);
    expect(pay.body.data.order.status).toBe('PAID');
    const res = (await desk.get(`/api/v1/hotel/reservations/${rsv.id}`)).body.data;
    expect(res.status).toBe('CHECKED_OUT');
    expect(res.folio).toMatchObject({ status: 'settled', orderId: order.id });
    const tasks = (await hk.get('/api/v1/hotel/housekeeping')).body.data;
    const task = tasks.find((x) => x.roomId === roomId);
    expect(task.room.status).toBe('VACANT_DIRTY');
    await hk.patch(`/api/v1/hotel/housekeeping/${task.id}`).send({ status: 'in_progress' });
    expect((await hk.patch(`/api/v1/hotel/housekeeping/${task.id}`).send({ status: 'done' })).status).toBe(200);
    const board = (await desk.get('/api/v1/hotel/rooms/board')).body.data;
    expect(board.rooms.find((x) => x.id === roomId).status).toBe('VACANT_CLEAN');
    expect((await hk.get('/api/v1/hotel/reservations')).status).toBe(403);
  });

  it('another hotel cannot see or touch this reservation (tenant isolation)', async () => {
    const other = await registerTenant('HOTEL');
    expect((await other.get(`/api/v1/hotel/reservations/${rsv.id}`)).status).toBe(404);
    expect((await other.post(`/api/v1/hotel/reservations/${rsv.id}/folio`).set(idem(other)).send({ kind: 'other', description: 'x charge', amountCents: 5 })).status).toBe(404);
    const spoof = await other.get(`/api/v1/hotel/reservations/${rsv.id}`).set('X-Business-Id', t.businessId);
    expect(spoof.status).toBe(403);
  });

  it('dashboard shows occupancy', async () => {
    const d = await t.get('/api/v1/dashboard');
    expect(d.status, JSON.stringify(d.body)).toBe(200);
    expect(JSON.stringify(d.body.data)).toContain('occupancyPercent');
  });
});

describe('Liquor wholesaler end-to-end: licences gate sales → delivery with proof → excise worksheet', () => {
  let t; let driver; let bar; let vodka; let tonic; let order; let delivery; let report;
  beforeAll(async () => {
    t = await registerTenant('LIQUOR_WHOLESALER');
    driver = await staff(t, 'DRIVER', 'drv');
    bar = (await t.post('/api/v1/customers').send({ name: 'Corner Bar LLC', phone: '+15559990000' })).body.data;
    vodka = (await t.post('/api/v1/catalog/products').send({ name: 'Vodka 12x750ml', priceCents: 15600, costCents: 11200, openingStock: 50, attributes: { exciseClass: 'spirits', volumeMl: 9000, abv: 40 } })).body.data;
    tonic = (await t.post('/api/v1/catalog/products').send({ name: 'Tonic case', priceCents: 1900, costCents: 1200, openingStock: 50 })).body.data;
    expect(vodka.attributes.abv).toBe(40);
  });

  it('blocks sales until both the wholesaler and the customer hold valid licences', async () => {
    const lines = [{ productId: vodka.id, quantity: 2 }, { productId: tonic.id, quantity: 1 }];
    let r = await t.post('/api/v1/orders').send({ customerId: bar.id, lines });
    expect(r.body.error.code).toBe('BUSINESS_LICENCE_INVALID');
    expect((await t.post('/api/v1/liquor/licences').send({ holderType: 'business', number: 'WH-1001', licenceType: 'Wholesaler', state: 'CA', expiresOn: day(365) })).status).toBe(201);
    r = await t.post('/api/v1/orders').send({ lines });
    expect(r.body.error.code).toBe('CUSTOMER_REQUIRED');
    const lic = await t.post('/api/v1/liquor/licences').send({ holderType: 'customer', customerId: bar.id, number: 'ON-55', licenceType: 'On-sale general', expiresOn: day(-1) });
    expect(lic.body.data.isValid).toBe(false);
    r = await t.post('/api/v1/orders').send({ customerId: bar.id, lines });
    expect(r.body.error.code).toBe('CUSTOMER_LICENCE_INVALID');
    expect((await t.get('/api/v1/liquor/licences?expiringWithinDays=30')).body.data.length).toBe(1);
    await t.patch(`/api/v1/liquor/licences/${lic.body.data.id}`).send({ expiresOn: day(200) });
    r = await t.post('/api/v1/orders').send({ customerId: bar.id, orderType: 'DELIVERY', lines });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    order = r.body.data;
    const pay = await t.post(`/api/v1/orders/${order.id}/payments`).set(idem(t)).send({ payments: [{ method: 'HOUSE_ACCOUNT', amountCents: order.totalCents }] });
    expect(pay.status, JSON.stringify(pay.body)).toBe(200);
  });

  it('suspending the customer licence blocks the next sale at payment time too', async () => {
    const lic = (await t.get(`/api/v1/liquor/licences?customerId=${bar.id}`)).body.data[0];
    const o = (await t.post('/api/v1/orders').send({ customerId: bar.id, lines: [{ productId: tonic.id, quantity: 1 }] })).body.data;
    await t.patch(`/api/v1/liquor/licences/${lic.id}`).send({ status: 'suspended' });
    const pay = await t.post(`/api/v1/orders/${o.id}/payments`).set(idem(t)).send({ payments: [{ method: 'HOUSE_ACCOUNT', amountCents: o.totalCents }] });
    expect(pay.body.error.code).toBe('CUSTOMER_LICENCE_INVALID');
    await t.patch(`/api/v1/liquor/licences/${lic.id}`).send({ status: 'active' });
    await t.post(`/api/v1/orders/${o.id}/void`).send({ reason: 'Test cleanup' });
  });

  it('schedules a delivery on the driver route; delivery needs proof and licence sighting', async () => {
    const route = (await t.post('/api/v1/liquor/routes').send({ name: 'Downtown Tue', dayOfWeek: 2, driverId: driver.userId })).body.data;
    const d = await t.post('/api/v1/liquor/deliveries').send({ orderId: order.id, routeId: route.id, scheduledOn: day(1) });
    expect(d.status, JSON.stringify(d.body)).toBe(201);
    delivery = d.body.data;
    expect((await t.post('/api/v1/liquor/deliveries').send({ orderId: order.id, scheduledOn: day(1) })).body.error.code).toBe('DELIVERY_EXISTS');
    const mine = (await driver.get('/api/v1/liquor/deliveries')).body.data;
    expect(mine.map((x) => x.id)).toEqual([delivery.id]);
    expect((await driver.post(`/api/v1/liquor/deliveries/${delivery.id}/status`).send({ status: 'out_for_delivery' })).status).toBe(200);
    const noProof = await driver.post(`/api/v1/liquor/deliveries/${delivery.id}/status`).send({ status: 'delivered', proof: { receivedBy: 'Sam' } });
    expect(noProof.body.error.code).toBe('PROOF_REQUIRED');
    const ok = await driver.post(`/api/v1/liquor/deliveries/${delivery.id}/status`).send({ status: 'delivered', proof: { receivedBy: 'Sam (manager)', licenceSighted: true } });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data.proof.receivedBy).toBe('Sam (manager)');
    expect((await driver.get('/api/v1/liquor/licences')).status).toBe(403);
  });

  it('excise worksheet: litres and proof gallons by class; unclassified items listed; filed periods are frozen', async () => {
    const period = todayIn('UTC').slice(0, 7);
    const r = await t.post('/api/v1/liquor/excise').send({ period, state: 'CA' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    report = r.body.data;
    const spirits = report.totals.classes.find((c) => c.exciseClass === 'spirits');
    expect(spirits.units).toBe(2);
    expect(spirits.litres).toBe(18);
    expect(spirits.gallons).toBeCloseTo(4.755, 3);
    expect(spirits.proofGallons).toBeCloseTo(3.804, 3);
    expect(report.totals.unclassified.map((u) => u.name)).toEqual(['Tonic case']);
    expect((await t.post(`/api/v1/liquor/excise/${report.id}/filed`)).status).toBe(200);
    const again = await t.post('/api/v1/liquor/excise').send({ period });
    expect(again.status).toBe(409);
  });
});
