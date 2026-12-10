import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '../../generated/main/index.js';
import { registerTenant, login } from '../helpers/api.js';
import { todayIn } from '../../src/shared/utils/dates.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const ok = (r, status = 200) => { expect(r.status, JSON.stringify(r.body)).toBe(status); return r.body.data; };
const db = new PrismaClient({ datasourceUrl: process.env.MIGRATION_MAIN_URL });
const bypass = (fn) => db.$transaction(async (tx) => { await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`; return fn(tx); });
const events = (businessId, type, orderId) => bypass((tx) => tx.outboxEvent.findMany({ where: { businessId, type, payload: { path: ['orderId'], equals: orderId } } }));

/**
 * Fast food (food engine, 15th platform) and the shared pickup screen: provisioning (grill / fryer / drinks stations,
 * Crew role, no tables), daily order numbers on counter orders, a meal deal from the combo builder, the order moving
 * Preparing → Ready only when every kitchen ticket is bumped (one pickup.ready event for the screen's chime), call
 * again, collected, back to preparing, pickup screen settings, Crew limits, and which platforms show the screen.
 */
describe('Fast food + pickup screen', () => {
  let t; let crew; let grill; let fryer; let burger; let fries; let friesReg; let soda; let meal;
  const sale = (body) => t.post('/api/v1/orders/checkout').set(idem(t)).send({ orderType: 'TAKEAWAY', sendToKitchen: true, ...body });
  const board = async (s = t) => ok(await s.get('/api/v1/food/pickup/board'));
  const pay = (cents) => [{ method: 'CASH', amountCents: cents, tenderedCents: cents }];

  beforeAll(async () => {
    t = await registerTenant('FAST_FOOD');
    const reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    const roles = (await t.get('/api/v1/roles')).body.data;
    const email = `crew${Date.now()}@test.abacco`;
    ok(await t.post('/api/v1/users').send({ name: 'Cam Crew', email, password: 'Crew!234xyz', roleId: roles.find((r) => r.key === 'CREW').id, mustChangePassword: false }), 201);
    crew = await login(email, 'Crew!234xyz', t.businessId);
  });
  afterAll(() => db.$disconnect());

  it('a new fast food business has grill, fryer and drinks stations, the Crew role, combos and the pickup screen', async () => {
    const stations = ok(await t.get('/api/v1/food/kitchen/stations'));
    expect(stations.map((s) => [s.name, s.kind])).toEqual([['Grill', 'grill'], ['Fryer', 'kitchen'], ['Drinks & desserts', 'cold']]);
    grill = stations[0]; fryer = stations[1];
    const roles = ok(await t.get('/api/v1/roles')).map((r) => r.key);
    expect(roles).toEqual(expect.arrayContaining(['CREW', 'CHEF', 'CASHIER']));
    const ent = ok(await t.get('/api/v1/me/entitlements'));
    expect(ent.modules).toEqual(expect.arrayContaining(['kds', 'kiosk', 'recipes']));
    expect(ent.modules).not.toContain('tables');
    expect(ok(await t.get('/api/v1/food/combos'))).toEqual([]);
    expect(await board()).toMatchObject({ preparing: [], ready: [], collected: [], kds: true, settings: { chime: true, announce: true } });
  });

  it('counter orders get the day\'s order number 1, 2 … and the kitchen ticket says CALL n · Name', async () => {
    burger = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Classic Burger', priceCents: 549, stationId: grill.id }), 201);
    fries = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Fries', priceCents: 299, stationId: fryer.id, variants: [{ name: 'Regular', priceCents: 299 }, { name: 'Large', priceCents: 399 }] }), 201);
    friesReg = fries.variants.find((v) => v.name === 'Regular');
    soda = ok(await t.post('/api/v1/catalog/products').send({ kind: 'GOODS', name: 'Can of Soda', priceCents: 199, openingStock: 20 }), 201);
    const a = ok(await sale({ meta: { callName: 'Ana Lopez' }, lines: [{ productId: burger.id, quantity: 1 }], payments: pay(549) }), 201).order;
    expect(a.meta.callout).toEqual({ number: 1, name: 'Ana Lopez' });
    const b = ok(await sale({ orderType: 'DINE_IN', lines: [{ productId: soda.id, quantity: 1 }], payments: pay(199) }), 201).order;
    expect(b.meta.callout.number).toBe(2);
    const seq = await bypass((tx) => tx.numberSequence.findFirst({ where: { businessId: t.businessId, type: `call:${todayIn('UTC')}` } }));
    expect(seq).toBeTruthy(); // one sequence per business day: numbers start again at 1 tomorrow
    const ticket = ok(await t.get('/api/v1/food/kitchen/tickets')).find((k) => k.orderId === a.id);
    expect(ticket.notes[0]).toBe('CALL 1 · Ana Lopez');
    const bd = await board();
    expect(bd.preparing.find((o) => o.orderId === a.id)).toMatchObject({ callNumber: 1, name: 'Ana', stage: 'sent' });
    // Only a can (nothing for the kitchen): it is handed over at the till and never shows.
    expect([...bd.preparing, ...bd.ready].some((o) => o.orderId === b.id)).toBe(false);
  });

  it('a meal deal splits across grill and fryer; Ready only when both are bumped, with one pickup.ready event', async () => {
    meal = ok(await t.post('/api/v1/food/combos').send({
      name: 'Burger Meal', priceCents: 899,
      slots: [{ label: 'Burger', options: [{ productId: burger.id }] }, { label: 'Side', options: [{ productId: fries.id, variantId: friesReg.id }] }],
    }), 201);
    const pos = ok(await t.get('/api/v1/catalog/pos')).products.find((p) => p.id === meal.id);
    expect(pos.modifierGroups.map((g) => g.name)).toEqual(['Burger', 'Side']);
    const o = ok(await sale({ meta: { callName: 'Ben' }, lines: [{ productId: burger.id, quantity: 1 }, { productId: fries.id, variantId: friesReg.id, quantity: 1 }, { productId: meal.id, modifierIds: pos.modifierGroups.map((g) => g.modifiers[0].id), quantity: 1 }], payments: pay(549 + 299 + 899) }), 201).order;
    expect(o.meta.callout.number).toBe(3);
    const tickets = ok(await t.get('/api/v1/food/kitchen/tickets')).filter((k) => k.orderId === o.id);
    expect(tickets.map((k) => k.stationId).sort()).toEqual([grill.id, fryer.id].sort());
    ok(await t.post(`/api/v1/food/kitchen/tickets/${tickets[0].id}/status`).send({ status: 'READY' }));
    expect((await board()).preparing.some((x) => x.orderId === o.id)).toBe(true);
    expect(await events(t.businessId, 'pickup.ready', o.id)).toHaveLength(0);
    ok(await t.post(`/api/v1/food/kitchen/tickets/${tickets[1].id}/status`).send({ status: 'READY' }));
    const bd = await board();
    expect(bd.ready.find((x) => x.orderId === o.id)).toMatchObject({ callNumber: 3, name: 'Ben', calls: 0 });
    const ev = await events(t.businessId, 'pickup.ready', o.id);
    expect(ev).toHaveLength(1);
    expect(ev[0].payload).toMatchObject({ callNumber: 3, name: 'Ben' });

    // Call again: the number is spoken once more and jumps to the front of the ready list.
    const call = ok(await crew.post(`/api/v1/food/pickup/orders/${o.id}/call`).send({}));
    expect(call.calls).toBe(1);
    expect(await events(t.businessId, 'pickup.called', o.id)).toHaveLength(1);
    expect((await board()).ready.find((x) => x.orderId === o.id).calledAt).toBeTruthy();

    // Collected at the counter: every ticket is served, the number leaves Ready.
    ok(await crew.post(`/api/v1/food/pickup/orders/${o.id}/collected`).send({}));
    const after = await board();
    expect(after.ready.some((x) => x.orderId === o.id)).toBe(false);
    expect(after.collected[0]).toMatchObject({ orderId: o.id, callNumber: 3 });
    expect(await events(t.businessId, 'pickup.collected', o.id)).toHaveLength(1);
    expect((await crew.post(`/api/v1/food/pickup/orders/${o.id}/call`).send({})).body.error.code).toBe('NOT_READY');
  });

  it('crew can mark an order ready from the pickup counter (bumps the kitchen) and send it back to preparing', async () => {
    const o = ok(await sale({ lines: [{ productId: burger.id, quantity: 2 }], payments: pay(1098) }), 201).order;
    expect((await crew.post(`/api/v1/food/pickup/orders/${o.id}/collected`).send({})).body.error.code).toBe('NOTHING_READY');
    ok(await crew.post(`/api/v1/food/pickup/orders/${o.id}/ready`).send({}));
    expect((await board()).ready.some((x) => x.orderId === o.id)).toBe(true);
    expect(ok(await t.get('/api/v1/food/kitchen/tickets')).find((k) => k.orderId === o.id).status).toBe('READY');
    expect((await crew.post(`/api/v1/food/pickup/orders/${o.id}/ready`).send({})).body.error.code).toBe('ALREADY_READY');
    ok(await crew.post(`/api/v1/food/pickup/orders/${o.id}/recall`).send({}));
    const bd = await board();
    expect(bd.preparing.find((x) => x.orderId === o.id)).toMatchObject({ stage: 'preparing' });
    expect(bd.ready.some((x) => x.orderId === o.id)).toBe(false);
    // A table-free order without a number (none on this platform) or another business's order is not found.
    expect((await crew.post('/api/v1/food/pickup/orders/00000000-0000-4000-8000-000000000000/ready').send({})).status).toBe(404);
  });

  it('pickup screen settings: voice, chime, names and ready time-out; only managers change them', async () => {
    const bad = await t.put('/api/v1/food/settings').send({ pickup: { voiceTemplate: 'Please collect' } });
    expect(bad.status).toBe(422);
    ok(await t.put('/api/v1/food/settings').send({ pickup: { announce: false, showNames: false, clearReadyAfterMinutes: 10, voiceTemplate: 'Number {number}{name}, your meal is ready', headline: 'Thanks for waiting!' } }));
    const bd = await board(crew);
    expect(bd.settings).toMatchObject({ announce: false, chime: true, showNames: false, clearReadyAfterMinutes: 10, headline: 'Thanks for waiting!' });
    expect(bd.preparing.every((x) => x.name === null)).toBe(true);
    expect((await crew.put('/api/v1/food/settings').send({ pickup: { announce: true } })).status).toBe(403);
    ok(await t.put('/api/v1/food/settings').send({ pickup: { showNames: true, announce: true } }));
  });

  it('Pub & bar numbers takeaway orders only; a tab gets none; retail has no pickup screen', async () => {
    const pub = await registerTenant('PUB_BAR');
    const dish = ok(await pub.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Fish & Chips', priceCents: 1400 }), 201);
    const take = ok(await pub.post('/api/v1/orders').send({ orderType: 'TAKEAWAY', lines: [{ productId: dish.id, quantity: 1 }] }), 201);
    expect(take.meta.callout.number).toBe(1);
    const dine = ok(await pub.post('/api/v1/orders').send({ orderType: 'DINE_IN', lines: [{ productId: dish.id, quantity: 1 }] }), 201);
    expect(dine.meta.callout).toBeUndefined();
    const shop = await registerTenant('SUPERMARKET');
    expect([403, 404]).toContain((await shop.get('/api/v1/food/pickup/board')).status);
  });
});
