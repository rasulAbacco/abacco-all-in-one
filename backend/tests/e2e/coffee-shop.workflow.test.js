import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const ok = (r, status = 200) => { expect(r.status, JSON.stringify(r.body)).toBe(status); return r.body.data; };

/**
 * Coffee shop (food engine, counter service): pay-first counter sale with size + milk + extra shot, call number
 * and name on the KDS ticket, barista bump / remake / recipe on screen, pickup board → collected, stamp card
 * earn → free drink (and back on void), the customer's usual, café report, and Restaurant left unchanged.
 */
describe('Coffee shop counter service', () => {
  let t; let reg; let latte; let large; let oat; let shot; let croissant; let barista; let customer; let beans; let milk;
  const sale = async (body, extra = {}) => {
    const r = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ orderType: 'TAKEAWAY', sendToKitchen: true, payments: [], ...body, ...extra });
    return r;
  };

  beforeAll(async () => {
    t = await registerTenant('COFFEE_SHOP');
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    barista = ok(await t.get('/api/v1/food/kitchen/stations')).find((s) => s.kind === 'barista');
    const milkGroup = ok(await t.post('/api/v1/catalog/modifier-groups').send({ name: 'Milk', minSelect: 0, maxSelect: 1, modifiers: [{ name: 'Whole milk', priceCents: 0 }, { name: 'Oat milk', priceCents: 60 }] }), 201);
    const extras = ok(await t.post('/api/v1/catalog/modifier-groups').send({ name: 'Extras', minSelect: 0, maxSelect: 3, modifiers: [{ name: 'Extra shot', priceCents: 90 }] }), 201);
    oat = milkGroup.modifiers.find((m) => m.name === 'Oat milk'); shot = extras.modifiers[0];
    latte = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Latte', priceCents: 450, stationId: barista.id, variants: [{ name: 'Regular', priceCents: 450 }, { name: 'Large', priceCents: 550 }], modifierGroupIds: [milkGroup.id, extras.id] }), 201);
    large = latte.variants.find((v) => v.name === 'Large');
    croissant = ok(await t.post('/api/v1/catalog/products').send({ kind: 'GOODS', name: 'Croissant', priceCents: 300, openingStock: 20 }), 201);
    beans = ok(await t.post('/api/v1/catalog/products').send({ kind: 'INGREDIENT', name: 'Espresso beans', unit: 'kg', priceCents: 0, costCents: 2400, openingStock: 5 }), 201);
    milk = ok(await t.post('/api/v1/catalog/products').send({ kind: 'INGREDIENT', name: 'Milk', unit: 'l', priceCents: 0, costCents: 120, openingStock: 20 }), 201);
    // Recipe per size: the Large uses more milk than the base recipe.
    ok(await t.put(`/api/v1/food/recipes/${latte.id}`).send({ yieldQty: 1, instructions: 'Pull a double shot, steam milk to 65°C, pour.', lines: [{ ingredientProductId: beans.id, quantity: 0.018, unit: 'kg' }, { ingredientProductId: milk.id, quantity: 0.2, unit: 'l' }] }));
    ok(await t.put(`/api/v1/food/recipes/${latte.id}`).send({ variantId: large.id, yieldQty: 1, instructions: 'Large: double shot, 300 ml milk.', lines: [{ ingredientProductId: beans.id, quantity: 0.018, unit: 'kg' }, { ingredientProductId: milk.id, quantity: 0.3, unit: 'l' }] }));
    customer = ok(await t.post('/api/v1/customers').send({ name: 'Sam Rivera', phone: '5550100' }), 201);
  });

  it('a counter sale gets call number 1 with the name, priced with size and options, and the barista ticket says CALL 1 · Sam', async () => {
    const r = await sale({ meta: { callName: 'Sam' }, customerId: customer.id, lines: [{ productId: latte.id, variantId: large.id, modifierIds: [oat.id, shot.id], quantity: 1 }, { productId: croissant.id, quantity: 1 }] });
    // No tender yet: the order is created open, then paid by card with a tip (the tip prompt on the counter POS).
    const order = ok(r, 201).order;
    expect(order.status).toBe('OPEN');
    expect(order.meta.callout).toEqual({ number: 1, name: 'Sam' });
    const latteLine = order.lines.find((l) => l.productId === latte.id);
    expect(latteLine.name).toBe('Latte (Large)');
    expect(Number(latteLine.modifiersCents)).toBe(150);
    const pay = await t.post(`/api/v1/orders/${order.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CARD', amountCents: order.totalCents, tipCents: 100, reference: 'T1' }] });
    const paid = ok(pay).order;
    expect(paid.status).toBe('PAID');
    expect(Number(paid.tipCents)).toBe(100);
    const ticket = ok(await t.get('/api/v1/food/kitchen/tickets')).find((k) => k.orderId === order.id);
    expect(ticket.stationId).toBe(barista.id);
    expect(ticket.notes[0]).toBe('CALL 1 · Sam');
    expect(ticket.items.map((i) => i.name)).toEqual(['Latte (Large)']); // the croissant is not made at the bar
    // Stock: the Large recipe (300 ml milk) was used, not the base one.
    const level = ok(await t.get(`/api/v1/catalog/products/${milk.id}`));
    expect(Number(level.stock)).toBeCloseTo(19.7, 3);
  });

  it('the next sale is call 2; the pickup board shows it preparing, then ready, then collected', async () => {
    const r = await sale({ meta: { callName: 'alex  johnson' }, lines: [{ productId: latte.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 500, tenderedCents: 500 }] });
    const order = ok(r, 201).order;
    expect(order.status).toBe('PAID');
    expect(order.meta.callout.number).toBe(2);
    let board = ok(await t.get('/api/v1/food/counter/board'));
    const prep = board.preparing.find((b) => b.orderId === order.id);
    expect(prep).toMatchObject({ callNumber: 2, name: 'alex', stage: 'sent' });
    const ticket = ok(await t.get('/api/v1/food/kitchen/tickets')).find((k) => k.orderId === order.id);
    ok(await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status: 'READY' }));
    board = ok(await t.get('/api/v1/food/counter/board'));
    expect(board.ready.map((b) => b.orderId)).toContain(order.id);
    ok(await t.post(`/api/v1/food/counter/orders/${order.id}/collected`).send({}));
    board = ok(await t.get('/api/v1/food/counter/board'));
    expect(board.collected[0]).toMatchObject({ orderId: order.id, callNumber: 2 });
    expect(board.ready.some((b) => b.orderId === order.id)).toBe(false);
  });

  it('barista sees the size-specific recipe and can remake a drink (rush ticket, bill unchanged)', async () => {
    const first = ok(await t.get('/api/v1/food/kitchen/tickets')).find((k) => k.notes[0] === 'CALL 1 · Sam');
    const cards = ok(await t.get(`/api/v1/food/kitchen/tickets/${first.id}/recipes`));
    expect(cards[0].recipe.sizeSpecific).toBe(true);
    expect(cards[0].recipe.ingredients.find((i) => i.name === 'Milk').quantity).toBe(0.3);
    expect(cards[0].recipe.instructions).toMatch(/300 ml/);
    const remake = ok(await t.post(`/api/v1/food/kitchen/tickets/${first.id}/remake`).send({ reason: 'Spilled' }), 201);
    expect(remake).toMatchObject({ priority: 'RUSH', status: 'NEW', orderId: first.orderId });
    expect(remake.notes).toEqual(['CALL 1 · Sam', `REMAKE of ${first.number} · Spilled`]);
    const board = ok(await t.get('/api/v1/food/kitchen/tickets'));
    expect(board[0].id).toBe(remake.id); // rush first
    const order = ok(await t.get(`/api/v1/orders/${first.orderId}`));
    expect(order.status).toBe('PAID');
  });

  it('stamp card: one stamp per paid drink, then a free drink costs 9 stamps; voiding gives them back', async () => {
    let card = ok(await t.get(`/api/v1/food/counter/customers/${customer.id}/stamps`));
    expect(card).toMatchObject({ enabled: true, stamps: 1, required: 9, rewardsAvailable: 0 });
    // 8 more drinks in one sale → 9 stamps (the croissant earns none).
    const r = await sale({ customerId: customer.id, lines: [{ productId: latte.id, quantity: 8 }, { productId: croissant.id, quantity: 1 }], payments: [{ method: 'CARD', amountCents: 3900, reference: 'T2' }] });
    expect(ok(r, 201).order.status).toBe('PAID');
    card = ok(await t.get(`/api/v1/food/counter/customers/${customer.id}/stamps`));
    expect(card).toMatchObject({ stamps: 9, rewardsAvailable: 1 });
    // Reward without the customer → refused, nothing sold.
    const noCustomer = await sale({ meta: { stampReward: { lineIndex: 0 } }, lines: [{ productId: latte.id, quantity: 1 }], payments: [] });
    expect(noCustomer.status).toBe(422);
    // Not a drink → refused.
    const notDrink = await sale({ customerId: customer.id, meta: { stampReward: { lineIndex: 0 } }, lines: [{ productId: croissant.id, quantity: 1 }], payments: [] });
    expect(notDrink.status).toBe(422);
    expect(notDrink.body.error.code).toBe('REWARD_NOT_ELIGIBLE');
    // Free Large latte with oat milk: the drink and its options are free; the croissant is paid.
    const free = await sale({ customerId: customer.id, meta: { stampReward: { lineIndex: 0 } }, lines: [{ productId: latte.id, variantId: large.id, modifierIds: [oat.id], quantity: 1 }, { productId: croissant.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 300, tenderedCents: 300 }] });
    const freeOrder = ok(free, 201).order;
    expect(freeOrder.status).toBe('PAID');
    expect(freeOrder.totalCents).toBe(300);
    expect(freeOrder.lines.find((l) => l.productId === latte.id).compReason).toBe('Stamp card reward');
    card = ok(await t.get(`/api/v1/food/counter/customers/${customer.id}/stamps`));
    expect(card.stamps).toBe(0); // 9 redeemed; the free drink earns nothing
    // A free drink on its own: nothing is due, so the sale closes without a tender.
    const earn = ok(await sale({ customerId: customer.id, lines: [{ productId: latte.id, quantity: 9 }], payments: [{ method: 'CARD', amountCents: 4050, reference: 'T4' }] }), 201).order;
    expect(earn.status).toBe('PAID');
    const onlyFree = ok(await sale({ customerId: customer.id, meta: { stampReward: { lineIndex: 0 } }, lines: [{ productId: latte.id, quantity: 1 }], payments: [] }), 201).order;
    expect(onlyFree).toMatchObject({ status: 'PAID', totalCents: 0 });
    expect(ok(await t.get(`/api/v1/food/counter/customers/${customer.id}/stamps`)).stamps).toBe(0);
    // An open order with a reward, voided → the 9 stamps come back.
    const again = ok(await sale({ customerId: customer.id, lines: [{ productId: latte.id, quantity: 9 }], payments: [{ method: 'CARD', amountCents: 4050, reference: 'T3' }] }), 201).order;
    expect(again.status).toBe('PAID');
    const open = ok(await t.post('/api/v1/orders').send({ orderType: 'TAKEAWAY', customerId: customer.id, meta: { stampReward: { lineIndex: 0 } }, lines: [{ productId: latte.id, quantity: 1 }] }), 201);
    expect(open.totalCents).toBe(0);
    expect(ok(await t.get(`/api/v1/food/counter/customers/${customer.id}/stamps`)).stamps).toBe(0);
    const v = await t.post(`/api/v1/orders/${open.id}/void`).send({ reason: 'Customer left' });
    expect(v.status, JSON.stringify(v.body)).toBe(200);
    expect(ok(await t.get(`/api/v1/food/counter/customers/${customer.id}/stamps`)).stamps).toBe(9);
  });

  it('the usual: the customer\'s most-ordered drink with its size and options, and their last order', async () => {
    const u = ok(await t.get(`/api/v1/food/counter/customers/${customer.id}/usual`));
    expect(u.favourites[0]).toMatchObject({ productId: latte.id, variantId: null, name: 'Latte' });
    expect(u.favourites.some((f) => f.variantId === large.id && f.modifierIds.length === 2)).toBe(true);
    expect(u.last.lines[0].productId).toBe(latte.id);
  });

  it('café report: sizes, 15-minute buckets, speed of service, options, remakes and stamps', async () => {
    const rep = ok(await t.get('/api/v1/food/counter/report'));
    expect(rep.bySize.find((s) => s.size === 'Large').units).toBeGreaterThanOrEqual(2);
    expect(rep.quarterHours.length).toBeGreaterThan(0);
    expect(rep.quarterHours[0].label).toMatch(/^\d\d:(00|15|30|45)$/);
    expect(rep.speed.orders).toBeGreaterThan(0);
    expect(rep.modifiers.find((m) => m.name === 'Oat milk').units).toBeGreaterThanOrEqual(2);
    expect(rep.remakes.tickets).toBe(1);
    expect(rep.stamps.freeDrinks).toBeGreaterThanOrEqual(1);
  });

  it('a restaurant has no counter service; its takeaway orders get a pickup number, table-free dine-in does not', async () => {
    const r = await registerTenant('RESTAURANT');
    const dish = ok(await r.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Dal', priceCents: 900 }), 201);
    const o = ok(await r.post('/api/v1/orders').send({ orderType: 'TAKEAWAY', meta: { callName: 'X' }, lines: [{ productId: dish.id, quantity: 1 }] }), 201);
    expect(o.meta.callout).toEqual({ number: 1, name: 'X' });
    const d = ok(await r.post('/api/v1/orders').send({ orderType: 'DINE_IN', lines: [{ productId: dish.id, quantity: 1 }] }), 201);
    expect(d.meta.callout).toBeUndefined();
    expect((await r.get('/api/v1/food/counter/board')).status).toBe(403);
    expect((await r.get('/api/v1/food/pickup/board')).status).toBe(200);
    // The POS Table View shows the pickup number on the takeaway card.
    const active = ok(await r.get('/api/v1/food/orders/active'));
    expect(active.find((x) => x.id === o.id)?.callNumber).toBe(1);
  });
});
