import { describe, expect, it, beforeAll } from 'vitest';
import { login, registerTenant } from '../helpers/api.js';
import { equalShares } from '../../src/engines/food/ordering/ordering.service.js';
import { allocate } from '../../src/engines/food/tips/tips.service.js';
import { classifyMenu } from '../../src/engines/food/restaurant-reports/restaurantReports.service.js';
import { isMenuOpen, localClock, orderableCategories } from '../../src/engines/food/menu/menu.service.js';
import { routeLine } from '../../src/engines/food/kitchen/kitchen.service.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const today = () => new Date().toISOString().slice(0, 10);
const ok = (r, status = 200) => expect(r.status, JSON.stringify(r.body)).toBe(status);

describe('Restaurant helpers (pure)', () => {
  it('equal split shares always add back to the total', () => {
    expect(equalShares(1000, 3)).toEqual([334, 333, 333]);
    expect(equalShares(7, 7).reduce((a, b) => a + b, 0)).toBe(7);
  });
  it('tip allocation by weight uses the largest remainder and never loses a cent', () => {
    const parts = allocate(1001, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1001);
    expect(allocate(1000, [300, 100])).toEqual([750, 250]);
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
  });
  it('daypart windows wrap past midnight', () => {
    const late = { isActive: true, startMinute: 22 * 60, endMinute: 2 * 60, days: [5] }; // Friday 22:00 → Sat 02:00
    expect(isMenuOpen(late, { day: 5, minute: 23 * 60 })).toBe(true);
    expect(isMenuOpen(late, { day: 6, minute: 60 })).toBe(true);
    expect(isMenuOpen(late, { day: 6, minute: 23 * 60 })).toBe(false);
    const cats = orderableCategories([{ ...late, categoryIds: ['a'] }, { isActive: true, startMinute: 600, endMinute: 900, days: [0, 1, 2, 3, 4, 5, 6], categoryIds: ['b'] }], { day: 2, minute: 700 });
    expect([...cats.open]).toEqual(['b']);
    expect(cats.scheduled.has('a')).toBe(true);
    expect(localClock(new Date('2026-11-30T12:00:00Z'), 'UTC')).toEqual({ day: 1, minute: 720 });
  });
  it('KDS routing: product station, then category rule, then first non-expo station', () => {
    const stations = [{ id: 'expo', kind: 'expo' }, { id: 'k', kind: 'kitchen' }, { id: 'b', kind: 'bar' }];
    const routes = new Map([['drinks', 'b']]);
    expect(routeLine({ categoryId: 'drinks' }, null, { stations, routes })).toBe('b');
    expect(routeLine({ stationId: 'k', categoryId: 'drinks' }, null, { stations, routes })).toBe('k');
    expect(routeLine({ categoryId: 'mains' }, { stationId: 'expo' }, { stations, routes })).toBe('k');
  });
  it('menu engineering classifies stars, plowhorses, puzzles and dogs', () => {
    const r = classifyMenu([
      { productId: 'a', quantity: 100, revenueCents: 200000, costCents: 50000 },
      { productId: 'b', quantity: 100, revenueCents: 100000, costCents: 80000 },
      { productId: 'c', quantity: 10, revenueCents: 40000, costCents: 5000 },
      { productId: 'd', quantity: 10, revenueCents: 10000, costCents: 9000 },
    ]);
    const cls = Object.fromEntries(r.items.map((i) => [i.productId, i.class]));
    expect(cls).toEqual({ a: 'STAR', b: 'PLOWHORSE', c: 'PUZZLE', d: 'DOG' });
  });
});

describe('Restaurant full platform (API)', () => {
  let t; let floor; let reg; let mains; let drinks; let steak; let soup; let cola; let stock; let sauce; let flour; let bar; let kitchen;
  beforeAll(async () => {
    t = await registerTenant('RESTAURANT');
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    floor = (await t.get('/api/v1/food/tables')).body.data;
    const st = (await t.get('/api/v1/food/kitchen/stations')).body.data;
    kitchen = st.find((s) => s.kind === 'kitchen'); bar = st.find((s) => s.kind === 'bar');
    mains = (await t.post('/api/v1/catalog/categories').send({ name: 'Mains' })).body.data;
    drinks = (await t.post('/api/v1/catalog/categories').send({ name: 'Cocktails' })).body.data;
    flour = (await t.post('/api/v1/catalog/products').send({ kind: 'INGREDIENT', name: 'Flour', unit: 'kg', priceCents: 0, costCents: 200, openingStock: 20 })).body.data;
    stock = (await t.post('/api/v1/catalog/products').send({ kind: 'INGREDIENT', name: 'Beef', unit: 'kg', priceCents: 0, costCents: 2000, openingStock: 20 })).body.data;
    steak = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Steak', categoryId: mains.id, priceCents: 3000, attributes: { allergens: ['dairy'], calories: 850 } })).body.data;
    soup = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Soup of the day', categoryId: mains.id, priceCents: 900 })).body.data;
    cola = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Mojito', categoryId: drinks.id, priceCents: 1200 })).body.data;
  });

  it('restaurant settings have defaults and can be updated (auto-gratuity)', async () => {
    const s = await t.get('/api/v1/food/settings');
    ok(s);
    expect(s.body.data.dayparts).toHaveLength(4);
    const u = await t.put('/api/v1/food/settings').send({ autoGratuity: { enabled: true, minGuests: 6, ratePercent: 18 }, tableCleaning: true });
    ok(u);
    expect(u.body.data.autoGratuity.ratePercent).toBe(18);
    expect((await t.put('/api/v1/food/settings').send({ unknown: 1 })).status).toBe(422);
  });

  it('floor plan editor saves positions and sizes in one call; board shows server and seated time', async () => {
    const [a, b] = floor[0].tables;
    const r = await t.put('/api/v1/food/tables/layout').send({ tables: [{ id: a.id, posX: 300, posY: 40, width: 160, height: 90, rotation: 90, shape: 'rect' }, { id: b.id, posX: 10, posY: 10, width: 80, height: 80, rotation: 0 }] });
    ok(r);
    const board = (await t.get('/api/v1/food/tables')).body.data[0].tables;
    expect(board.find((x) => x.id === a.id)).toMatchObject({ posX: 300, width: 160, rotation: 90, shape: 'rect' });
    expect((await t.put('/api/v1/food/tables/layout').send({ tables: [{ id: '00000000-0000-7000-8000-000000000000', posX: 1, posY: 1, width: 80, height: 80, rotation: 0 }] })).status).toBe(404);
  });

  it('KDS routing rules send cocktails to the bar; expo stations are refused', async () => {
    const st = await t.post('/api/v1/food/kitchen/stations').send({ name: 'Expo', kind: 'expo' });
    ok(st, 201);
    expect((await t.put('/api/v1/food/kitchen/routes').send({ routes: [{ categoryId: drinks.id, stationId: st.body.data.id }] })).body.error.code).toBe('ROUTE_TO_EXPO');
    const r = await t.put('/api/v1/food/kitchen/routes').send({ routes: [{ categoryId: drinks.id, stationId: bar.id }, { categoryId: mains.id, stationId: kitchen.id }] });
    ok(r);
    expect(r.body.data).toHaveLength(2);
  });

  let order;
  it('large party gets auto-gratuity; courses are held and fired; seats and courses reach the KDS', async () => {
    const tbl = floor[0].tables[0];
    const o = await t.post(`/api/v1/food/tables/${tbl.id}/open`).send({ guests: 6 });
    ok(o, 201);
    order = o.body.data;
    expect(Number(order.serviceChargeRate)).toBe(18);
    const add = await t.post(`/api/v1/orders/${order.id}/lines`).send({ lines: [
      { productId: soup.id, quantity: 2, seat: 1, course: 1 }, { productId: cola.id, quantity: 2, seat: 2, course: 1 },
      { productId: steak.id, quantity: 1, seat: 1, course: 2 }, { productId: steak.id, quantity: 1, seat: 2, course: 2 },
    ] });
    ok(add);
    const courses = (await t.get(`/api/v1/food/orders/${order.id}/courses`)).body.data;
    expect(courses).toEqual([{ course: 1, items: 2, held: 2, sent: 0 }, { course: 2, items: 2, held: 2, sent: 0 }]);
    const fire1 = await t.post(`/api/v1/food/orders/${order.id}/fire`).send({ course: 1 });
    ok(fire1);
    let board = (await t.get('/api/v1/food/kitchen/tickets')).body.data.filter((k) => k.orderId === order.id);
    expect(board.map((k) => k.stationId).sort()).toEqual([bar.id, kitchen.id].sort());
    expect(board.find((k) => k.stationId === kitchen.id).items[0]).toMatchObject({ seat: 1, course: 1, allergens: [] });
    expect((await t.post(`/api/v1/food/orders/${order.id}/fire`).send({ course: 1 })).body.error.code).toBe('NOTHING_TO_SEND');
    ok(await t.post(`/api/v1/food/orders/${order.id}/fire`).send({ course: 2 }));
    board = (await t.get('/api/v1/food/kitchen/tickets')).body.data.filter((k) => k.orderId === order.id);
    const c2 = board.find((k) => k.course === 2);
    expect(c2.items.every((i) => i.allergens.includes('dairy'))).toBe(true);
  });

  it('all-day counts, expo view and serving a whole order', async () => {
    const allDay = (await t.get('/api/v1/food/kitchen/all-day')).body.data;
    expect(allDay.find((r) => r.name === 'Steak').quantity).toBe(2);
    const expo = (await t.get('/api/v1/food/kitchen/expo')).body.data.find((o) => o.orderId === order.id);
    expect(expo.tickets.length).toBe(3);
    expect(expo.allReady).toBe(false);
    expect((await t.post(`/api/v1/food/kitchen/orders/${order.id}/served`)).body.error.code).toBe('NOTHING_READY');
    for (const k of expo.tickets) ok(await t.post(`/api/v1/food/kitchen/tickets/${k.id}/status`).send({ status: 'READY' }));
    expect((await t.get('/api/v1/food/kitchen/expo')).body.data.find((o) => o.orderId === order.id).allReady).toBe(true);
    const served = await t.post(`/api/v1/food/kitchen/orders/${order.id}/served`);
    ok(served);
    expect(served.body.data.every((k) => k.status === 'SERVED')).toBe(true);
  });

  it('repeat round re-orders the last round with the same seats', async () => {
    const r = await t.post(`/api/v1/food/orders/${order.id}/repeat`).send({});
    ok(r);
    const steaks = r.body.data.lines.filter((l) => l.status === 'ACTIVE' && l.name === 'Steak');
    expect(steaks).toHaveLength(4);
    expect(steaks.filter((l) => l.sentAt).length).toBe(4);
  });

  it('comps need a reason and the permission; a waiter needs a manager override; the bill reprices', async () => {
    const o = (await t.get(`/api/v1/orders/${order.id}`)).body.data;
    const soupLine = o.lines.find((l) => l.name === 'Soup of the day');
    expect((await t.post(`/api/v1/orders/${order.id}/lines/${soupLine.id}/comp`).send({ reason: 'x' })).status).toBe(422);
    const c = await t.post(`/api/v1/orders/${order.id}/lines/${soupLine.id}/comp`).send({ reason: 'Cold soup' });
    ok(c);
    const line = c.body.data.lines.find((l) => l.id === soupLine.id);
    expect(line.compReason).toBe('Cold soup');
    expect(Number(line.netCents)).toBe(0);
    expect((await t.post(`/api/v1/orders/${order.id}/lines/${soupLine.id}/comp`).send({ reason: 'again' })).body.error.code).toBe('LINE_COMPED');
    expect((await t.patch(`/api/v1/orders/${order.id}/lines/${soupLine.id}`).send({ discountPercent: 10 })).body.error.code).toBe('LINE_COMPED');

    const roles = (await t.get('/api/v1/roles')).body.data;
    const email = `waiter${Date.now()}@test.abacco`;
    ok(await t.post('/api/v1/users').send({ name: 'Wai Ter', email, password: 'Waiter!234x', roleId: roles.find((r) => r.key === 'WAITER').id, mustChangePassword: false }), 201);
    const waiter = await login(email, 'Waiter!234x', t.businessId);
    const steakLine = o.lines.find((l) => l.name === 'Steak');
    const denied = await waiter.post(`/api/v1/orders/${order.id}/lines/${steakLine.id}/comp`).send({ reason: 'Overcooked' });
    expect(denied.body.error.code).toBe('OVERRIDE_REQUIRED');
  });

  it('pre-bill prints a guest check and flags the table; split by seat creates one bill per seat', async () => {
    const pb = await t.post(`/api/v1/food/orders/${order.id}/prebill`).send({});
    ok(pb);
    expect(pb.body.data.document.lines.some((l) => l.text === 'GUEST CHECK — NOT A RECEIPT')).toBe(true);
    expect((await t.get('/api/v1/food/tables')).body.data[0].tables.find((x) => x.id === floor[0].tables[0].id).status).toBe('BILL_REQUESTED');
    const sp = await t.post(`/api/v1/food/orders/${order.id}/split-by-seat`);
    ok(sp, 201);
    expect(sp.body.data.original.seat).toBe(1);
    expect(sp.body.data.bills.map((b) => b.seat)).toEqual([2]);
    const seat2 = (await t.get(`/api/v1/orders/${sp.body.data.bills[0].orderId}`)).body.data;
    expect(seat2.lines.every((l) => l.seat === 2)).toBe(true);
    const eq = await t.get(`/api/v1/food/orders/${seat2.id}/split-equal?ways=3`);
    ok(eq);
    expect(eq.body.data.shares.reduce((s, x) => s + x.amountCents, 0)).toBe(Number(seat2.totalCents));
    for (const sh of eq.body.data.shares) ok(await t.post(`/api/v1/orders/${seat2.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CASH', amountCents: sh.amountCents, splitLabel: sh.label }] }));
    expect((await t.get(`/api/v1/orders/${seat2.id}`)).body.data.status).toBe('PAID');
  });

  let cardPayment;
  it('pays by card with a tip, adjusts the tip once; a second change needs the tip-adjust permission (owner has it)', async () => {
    const o = (await t.get(`/api/v1/orders/${order.id}`)).body.data;
    const pay = await t.post(`/api/v1/orders/${order.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CARD', amountCents: Number(o.totalCents), tipCents: 500, cardLast4: '4242' }] });
    ok(pay);
    cardPayment = pay.body.data.order.payments.find((p) => p.method === 'CARD');
    const adj = await t.post(`/api/v1/payments/${cardPayment.id}/tip`).send({ tipCents: 900, reason: 'signed slip' });
    ok(adj);
    expect(Number((await t.get(`/api/v1/orders/${order.id}`)).body.data.tipCents)).toBe(900);
    ok(await t.post(`/api/v1/payments/${cardPayment.id}/tip`).send({ tipCents: 1000 }));
    const cashPay = (await t.get(`/api/v1/orders/${order.id}`)).body.data;
    expect(Number(cashPay.tipCents)).toBe(1000);
    const tableNow = (await t.get('/api/v1/food/tables')).body.data[0].tables.find((x) => x.id === floor[0].tables[0].id);
    expect(tableNow.status).toBe('CLEANING');
  });

  it('daypart menus hide scheduled categories outside their window; unscheduled categories stay orderable', async () => {
    const now = new Date();
    const minute = now.getUTCHours() * 60 + now.getUTCMinutes();
    // A window that is closed right now (two hours from now, for one hour), every day.
    const start = (minute + 120) % 1440; const end = (minute + 180) % 1440;
    const m = await t.post('/api/v1/food/menu/menus').send({ name: 'Brunch', startMinute: start, endMinute: end, categoryIds: [mains.id] });
    ok(m, 201);
    const av = (await t.get('/api/v1/food/menu/availability')).body.data;
    expect(av.hiddenCategoryIds).toContain(mains.id);
    const tbl = floor[0].tables[2];
    const o = (await t.post(`/api/v1/food/tables/${tbl.id}/open`).send({ guests: 2 })).body.data;
    expect((await t.post(`/api/v1/orders/${o.id}/lines`).send({ lines: [{ productId: steak.id, quantity: 1 }] })).body.error.code).toBe('ITEM_NOT_ON_MENU');
    ok(await t.post(`/api/v1/orders/${o.id}/lines`).send({ lines: [{ productId: cola.id, quantity: 1 }] }));
    ok(await t.delete(`/api/v1/food/menu/menus/${m.body.data.id}`));
    ok(await t.post(`/api/v1/orders/${o.id}/lines`).send({ lines: [{ productId: steak.id, quantity: 1 }] }));
  });

  it('limited quantity: counts down, 86s the item at zero, and a void puts it back', async () => {
    ok(await t.put(`/api/v1/food/menu/limits/${soup.id}`).send({ remaining: 2, dailyQty: 10 }));
    const tbl = floor[0].tables[3];
    const o = (await t.post(`/api/v1/food/tables/${tbl.id}/open`).send({ guests: 2 })).body.data;
    expect((await t.post(`/api/v1/orders/${o.id}/lines`).send({ lines: [{ productId: soup.id, quantity: 3 }] })).body.error.code).toBe('ITEM_SOLD_OUT');
    const add = await t.post(`/api/v1/orders/${o.id}/lines`).send({ lines: [{ productId: soup.id, quantity: 2 }] });
    ok(add);
    let limits = (await t.get('/api/v1/food/menu/limits')).body.data;
    expect(limits.find((l) => l.productId === soup.id)).toMatchObject({ remaining: 0, isAvailable: false });
    expect((await t.post(`/api/v1/orders/${o.id}/lines`).send({ lines: [{ productId: soup.id, quantity: 1 }] })).body.error.code).toBe('ITEM_UNAVAILABLE');
    const line = add.body.data.lines.find((l) => l.productId === soup.id);
    ok(await t.post(`/api/v1/orders/${o.id}/lines/${line.id}/void`).send({ reason: 'wrong table' }));
    limits = (await t.get('/api/v1/food/menu/limits')).body.data;
    expect(limits.find((l) => l.productId === soup.id)).toMatchObject({ remaining: 2, isAvailable: true });
    ok(await t.post(`/api/v1/food/menu/items/${soup.id}/86`).send({ isAvailable: false }));
    expect((await t.get('/api/v1/food/menu/availability')).body.data.unavailable.map((p) => p.id)).toContain(soup.id);
    ok(await t.post(`/api/v1/food/menu/items/${soup.id}/86`).send({ isAvailable: true }));
    ok(await t.delete(`/api/v1/food/menu/limits/${soup.id}`));
    ok(await t.post(`/api/v1/orders/${o.id}/void`).send({ reason: 'test cleanup' }));
  });

  it('reservations: suggested tables, deposit lifecycle, seating with a table chosen at the door', async () => {
    const when = new Date(Date.now() + 3 * 3600000).toISOString();
    const sug = await t.get(`/api/v1/food/reservations/suggest-tables?reservedFor=${encodeURIComponent(when)}&partySize=4`);
    ok(sug);
    expect(sug.body.data.length).toBeGreaterThan(0);
    expect(sug.body.data.every((x) => x.capacity >= 4)).toBe(true);
    const r = await t.post('/api/v1/food/reservations').send({ guestName: 'Okafor', partySize: 4, reservedFor: when, depositCents: 2000 });
    ok(r, 201);
    expect(r.body.data.depositStatus).toBe('REQUESTED');
    expect((await t.post(`/api/v1/food/reservations/${r.body.data.id}/deposit`).send({ status: 'FORFEITED' })).body.error.code).toBe('BAD_DEPOSIT_TRANSITION');
    ok(await t.post(`/api/v1/food/reservations/${r.body.data.id}/deposit`).send({ status: 'PAID', reference: 'link-123' }));
    expect((await t.post(`/api/v1/food/reservations/${r.body.data.id}/status`).send({ status: 'SEATED' })).body.error.code).toBe('TABLE_REQUIRED');
    const seat = await t.post(`/api/v1/food/reservations/${r.body.data.id}/status`).send({ status: 'SEATED', tableId: sug.body.data[0].id });
    ok(seat);
    const o = (await t.get(`/api/v1/orders/${seat.body.data.orderId}`)).body.data;
    expect(o.meta.reservationDepositCents).toBe(2000);
    const list = await t.get(`/api/v1/food/reservations?date=${today()}&to=${new Date(Date.now() + 86400000).toISOString().slice(0, 10)}`);
    expect(list.body.data.some((x) => x.id === r.body.data.id)).toBe(true);
  });

  it('waitlist: add, notify, seat on a table (opens the bill), closed entries are locked', async () => {
    const free = (await t.get('/api/v1/food/tables')).body.data.flatMap((a) => a.tables).find((x) => x.status === 'FREE' && x.capacity >= 2);
    const w = await t.post('/api/v1/food/waitlist').send({ guestName: 'Lee', phone: '+15550001111', partySize: 2, quotedMinutes: 20 });
    ok(w, 201);
    const n = await t.post(`/api/v1/food/waitlist/${w.body.data.id}/status`).send({ status: 'NOTIFIED' });
    ok(n);
    expect(n.body.data.status).toBe('NOTIFIED');
    const list = (await t.get('/api/v1/food/waitlist')).body.data;
    expect(list.find((x) => x.id === w.body.data.id).position).toBeGreaterThan(0);
    const s = await t.post(`/api/v1/food/waitlist/${w.body.data.id}/seat`).send({ tableId: free.id });
    ok(s, 201);
    expect(s.body.data.order.tableId).toBe(free.id);
    expect((await t.post(`/api/v1/food/waitlist/${w.body.data.id}/status`).send({ status: 'LEFT' })).body.error.code).toBe('WAITLIST_CLOSED');
  });

  it('recipes: sub-recipes explode when made to order, cycles are refused, prep list totals ingredients', async () => {
    sauce = (await t.post('/api/v1/catalog/products').send({ kind: 'INGREDIENT', name: 'Pepper sauce', unit: 'l', priceCents: 0, trackStock: false })).body.data;
    ok(await t.put(`/api/v1/food/recipes/${sauce.id}`).send({ yieldQty: 1, lines: [{ ingredientProductId: flour.id, quantity: 0.5, unit: 'kg' }] }));
    const r = await t.put(`/api/v1/food/recipes/${steak.id}`).send({ lines: [{ ingredientProductId: stock.id, quantity: 0.3, unit: 'kg' }, { ingredientProductId: sauce.id, quantity: 0.1, unit: 'l' }] });
    ok(r);
    expect(r.body.data.portionCostCents).toBe(600 + 10);
    expect(r.body.data.lines.find((l) => l.ingredientProductId === sauce.id).isSubRecipe).toBe(true);
    expect((await t.put(`/api/v1/food/recipes/${sauce.id}`).send({ lines: [{ ingredientProductId: steak.id, quantity: 1 }] })).body.error.code).toBe('RECIPE_CYCLE');
    const list = (await t.get('/api/v1/food/recipes')).body.data.find((x) => x.productId === steak.id);
    expect(list.foodCostPercent).toBeCloseTo((610 / 3000) * 100, 1);
    const prep = await t.post('/api/v1/food/recipes/prep-list').send({ items: [{ productId: steak.id, quantity: 10 }] });
    ok(prep);
    expect(prep.body.data.prepItems.find((p) => p.productId === sauce.id).required).toBe(1);
    expect(prep.body.data.ingredients.find((p) => p.productId === flour.id).required).toBe(0.5);
    expect(prep.body.data.ingredients.find((p) => p.productId === stock.id).required).toBe(3);
    // Selling a steak now deducts beef and (through the made-to-order sauce) flour.
    const before = (await t.get('/api/v1/inventory/levels')).body.data;
    const sale = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ orderType: 'TAKEAWAY', lines: [{ productId: steak.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 5000, tenderedCents: 5000 }] });
    ok(sale, 201);
    const after = (await t.get('/api/v1/inventory/levels')).body.data;
    const q = (rows, id) => Number(rows.find((l) => l.productId === id).quantity);
    expect(q(before, stock.id) - q(after, stock.id)).toBeCloseTo(0.3, 3);
    expect(q(before, flour.id) - q(after, flour.id)).toBeCloseTo(0.05, 3);
  });

  it('tip pool: preview by hours, finalize once, overlapping payout refused', async () => {
    const owner = await t.post('/api/v1/staff').send({ name: 'Sam Server', userId: t.user.id, position: 'Server', hourlyRateCents: 1500 });
    ok(owner, 201);
    const busser = await t.post('/api/v1/staff').send({ name: 'Bo Busser', position: 'Busser', hourlyRateCents: 1200 });
    ok(busser, 201);
    for (const [s, hours] of [[owner.body.data, 4], [busser.body.data, 2]]) {
      const e = await t.post('/api/v1/staff/time/clock-in').send({ staffId: s.id });
      ok(e, 201);
      ok(await t.post('/api/v1/staff/time/clock-out').send({ staffId: s.id }));
      const now = Date.now();
      ok(await t.patch(`/api/v1/staff/time/entries/${e.body.data.id}`).send({ clockInAt: new Date(now - hours * 3600000 - 60000).toISOString(), clockOutAt: new Date(now - 60000).toISOString(), reason: 'test hours' }));
    }
    const sum = await t.get(`/api/v1/food/tips/summary?from=${today()}&to=${today()}`);
    ok(sum);
    expect(sum.body.data.totalCents).toBe(1000);
    const pv = await t.get(`/api/v1/food/tips/pool?from=${today()}&to=${today()}&basis=hours&poolPercent=50`);
    ok(pv);
    const d = pv.body.data;
    expect(d.totalTipsCents).toBe(1000);
    expect(d.pooledCents).toBe(500);
    const sam = d.lines.find((l) => l.staffName === 'Sam Server'); const bo = d.lines.find((l) => l.staffName === 'Bo Busser');
    expect(sam.shareCents + bo.shareCents).toBe(500);
    expect(sam.shareCents).toBeGreaterThan(bo.shareCents);
    expect(sam.directTipsCents).toBe(500);
    const fin = await t.post('/api/v1/food/tips/distributions').set(idem(t)).send({ from: today(), to: today(), basis: 'hours', poolPercent: 50 });
    ok(fin, 201);
    expect(fin.body.data.lines.length).toBe(2);
    expect((await t.post('/api/v1/food/tips/distributions').set(idem(t)).send({ from: today(), to: today() })).body.error.code).toBe('TIPS_ALREADY_DISTRIBUTED');
    expect((await t.get('/api/v1/food/tips/distributions')).body.data).toHaveLength(1);
  });

  it('restaurant reports: covers, dayparts, turnover, kitchen times, voids/comps, labour; menu engineering; food cost', async () => {
    const r = await t.get(`/api/v1/food/reports/summary?from=${today()}&to=${today()}`);
    ok(r);
    const d = r.body.data;
    expect(d.totals.covers).toBeGreaterThanOrEqual(6);
    expect(d.dayparts.reduce((s, p) => s + p.orders, 0)).toBe(d.totals.orders);
    expect(d.tables.rows.find((x) => x.tableId === floor[0].tables[0].id).turns).toBe(1);
    expect(d.kitchen.length).toBeGreaterThan(0);
    expect(d.comps.count).toBe(1);
    expect(d.voids.lineCount).toBeGreaterThanOrEqual(1);
    expect(d.totals.labourCents).toBe(4 * 1500 + 2 * 1200);
    const me = await t.get(`/api/v1/food/reports/menu-engineering?from=${today()}&to=${today()}`);
    ok(me);
    expect(me.body.data.items.find((i) => i.productId === steak.id)).toBeTruthy();
    expect(me.body.data.items.every((i) => i.productId !== soup.id || i.quantity > 0)).toBe(true);
    const fc = await t.get(`/api/v1/food/reports/food-cost?from=${today()}&to=${today()}`);
    ok(fc);
    expect(fc.body.data.ingredients.find((i) => i.productId === stock.id).theoretical).toBeCloseTo(0.3, 3);
  });

  it('another tenant cannot see or change this restaurant\'s new records', async () => {
    const other = await registerTenant('RESTAURANT');
    expect((await other.get('/api/v1/food/tips/distributions')).body.data).toHaveLength(0);
    expect((await other.get('/api/v1/food/waitlist?view=today')).body.data).toHaveLength(0);
    expect((await other.get('/api/v1/food/kitchen/routes')).body.data).toHaveLength(0);
    expect((await other.put(`/api/v1/food/menu/limits/${steak.id}`).send({ remaining: 5 })).status).toBe(404);
    expect((await other.post(`/api/v1/food/orders/${order.id}/prebill`).send({})).status).toBe(404);
  });
});
