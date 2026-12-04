import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });

describe('Restaurant end-to-end: table → order → KOT/KDS → bill → split pay → table free → recipe stock', () => {
  let t; let floor; let curry; let naan; let chicken; let spice; let reg; let order;
  beforeAll(async () => {
    t = await registerTenant('RESTAURANT');
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
  });

  it('new restaurant is provisioned with a floor plan and kitchen stations', async () => {
    const f = await t.get('/api/v1/food/tables');
    expect(f.status, JSON.stringify(f.body)).toBe(200);
    floor = f.body.data;
    expect(floor[0].tables.length).toBe(8);
    const st = await t.get('/api/v1/food/kitchen/stations');
    expect(st.body.data.map((s) => s.name)).toEqual(['Kitchen', 'Bar']);
  });

  it('sets up a menu item with a required modifier group and a recipe', async () => {
    chicken = (await t.post('/api/v1/catalog/products').send({ kind: 'INGREDIENT', name: 'Chicken', unit: 'kg', priceCents: 0, costCents: 900, openingStock: 10 })).body.data;
    spice = (await t.post('/api/v1/catalog/modifier-groups').send({ name: 'Spice', minSelect: 1, maxSelect: 1, modifiers: [{ name: 'Mild' }, { name: 'Hot' }, { name: 'Extra cheese', priceCents: 150 }] })).body.data;
    expect(spice.modifiers).toHaveLength(3);
    curry = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Butter Chicken', priceCents: 1500, modifierGroupIds: [spice.id] })).body.data;
    naan = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Butter Naan', priceCents: 300 })).body.data;
    const r = await t.put(`/api/v1/food/recipes/${curry.id}`).send({ lines: [{ ingredientProductId: chicken.id, quantity: 0.25, unit: 'kg' }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.portionCostCents).toBe(225);
  });

  it('opens a table and refuses a second bill on it', async () => {
    const tbl = floor[0].tables[0];
    const o = await t.post(`/api/v1/food/tables/${tbl.id}/open`).send({ guests: 4 });
    expect(o.status, JSON.stringify(o.body)).toBe(201);
    order = o.body.data;
    expect(order.orderType).toBe('DINE_IN');
    const again = await t.post(`/api/v1/food/tables/${tbl.id}/open`).send({ guests: 2 });
    expect(again.body.error.code).toBe('TABLE_OCCUPIED');
    const board = await t.get('/api/v1/food/tables');
    expect(board.body.data[0].tables[0].status).toBe('OCCUPIED');
  });

  it('enforces required modifiers, then sends a round to the kitchen (KOT)', async () => {
    const missing = await t.post(`/api/v1/orders/${order.id}/lines`).send({ lines: [{ productId: curry.id, quantity: 1 }] });
    expect(missing.body.error.code).toBe('MODIFIER_REQUIRED');
    const hot = spice.modifiers.find((m) => m.name === 'Hot');
    const add = await t.post(`/api/v1/orders/${order.id}/lines`).send({ sendToKitchen: true, lines: [{ productId: curry.id, quantity: 2, modifierIds: [hot.id], notes: 'no coriander' }, { productId: naan.id, quantity: 4 }] });
    expect(add.status, JSON.stringify(add.body)).toBe(200);
    expect(add.body.data.subtotalCents).toBe(4200);
    const kds = await t.get('/api/v1/food/kitchen/tickets');
    const ticket = kds.body.data.find((k) => k.orderId === order.id);
    expect(ticket.items).toHaveLength(2);
    expect(ticket.tableName).toBe(floor[0].tables[0].name);
    expect(ticket.items[0].modifiers).toContain('Hot');
    const print = await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/print`);
    expect(print.body.data.document.lines.some((l) => l.text?.includes('no coriander'))).toBe(true);
  });

  it('kitchen bumps: accepted → ready (table shows ready) → served; bad transitions rejected', async () => {
    const ticket = (await t.get('/api/v1/food/kitchen/tickets')).body.data.find((k) => k.orderId === order.id);
    expect((await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status: 'SERVED' })).body.error.code).toBe('BAD_TICKET_TRANSITION');
    await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status: 'ACCEPTED' });
    const ready = await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status: 'READY' });
    expect(ready.body.data.status).toBe('READY');
    const board = await t.get('/api/v1/food/tables');
    expect(board.body.data[0].tables[0].order.readyTickets).toBe(1);
    const o = await t.get(`/api/v1/orders/${order.id}`);
    expect(o.body.data.lines.every((l) => l.kitchenStatus === 'ready')).toBe(true);
    await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status: 'SERVED' });
  });

  it('a second round, then voiding a sent item cancels it on the KDS', async () => {
    const add = await t.post(`/api/v1/orders/${order.id}/lines`).send({ sendToKitchen: true, lines: [{ productId: naan.id, quantity: 1 }] });
    const line = add.body.data.lines.at(-1);
    const tickets = (await t.get('/api/v1/food/kitchen/tickets')).body.data.filter((k) => k.orderId === order.id);
    expect(tickets[0].round).toBe(2);
    const v = await t.post(`/api/v1/orders/${order.id}/lines/${line.id}/void`).send({ reason: 'guest changed mind' });
    expect(v.status, JSON.stringify(v.body)).toBe(200);
    const after = (await t.get('/api/v1/food/kitchen/tickets?view=history')).body.data.find((k) => k.id === tickets[0].id);
    expect(after.status).toBe('CANCELLED');
  });

  it('voiding a whole bill cancels its kitchen tickets and frees the table', async () => {
    const tbl = floor[0].tables.at(-1);
    const o = (await t.post(`/api/v1/food/tables/${tbl.id}/open`).send({ guests: 2 })).body.data;
    await t.post(`/api/v1/orders/${o.id}/lines`).send({ sendToKitchen: true, lines: [{ productId: naan.id, quantity: 2 }] });
    const ticket = (await t.get('/api/v1/food/kitchen/tickets')).body.data.find((k) => k.orderId === o.id);
    expect(ticket.status).toBe('NEW');
    const v = await t.post(`/api/v1/orders/${o.id}/void`).send({ reason: 'guest left' });
    expect(v.status, JSON.stringify(v.body)).toBe(200);
    expect((await t.get('/api/v1/food/kitchen/tickets')).body.data.some((k) => k.orderId === o.id)).toBe(false);
    const after = (await t.get('/api/v1/food/kitchen/tickets?view=history')).body.data.find((k) => k.id === ticket.id);
    expect(after.status).toBe('CANCELLED');
    const board = (await t.get('/api/v1/food/tables')).body.data[0].tables;
    expect(board.find((x) => x.id === tbl.id).status).toBe('FREE');
  });

  it('splitting a bill by items moves those dishes to the new bill on the kitchen display too', async () => {
    const tbl = floor[0].tables.at(-2);
    const o = (await t.post(`/api/v1/food/tables/${tbl.id}/open`).send({ guests: 2 })).body.data;
    const add = await t.post(`/api/v1/orders/${o.id}/lines`).send({ sendToKitchen: true, lines: [{ productId: naan.id, quantity: 1 }, { productId: naan.id, quantity: 2, notes: 'well done' }] });
    const [keep, go] = add.body.data.lines;
    const before = (await t.get('/api/v1/food/kitchen/tickets')).body.data.find((k) => k.orderId === o.id);
    expect(before.items).toHaveLength(2);
    const sp = await t.post(`/api/v1/orders/${o.id}/split`).send({ lineIds: [go.id] });
    expect(sp.status, JSON.stringify(sp.body)).toBe(201);
    const child = sp.body.data.split;
    const live = (await t.get('/api/v1/food/kitchen/tickets')).body.data;
    const orig = live.find((k) => k.id === before.id);
    const moved = live.find((k) => k.orderId === child.id);
    expect(orig.items.map((i) => i.orderLineId)).toEqual([keep.id]);
    expect(orig.notes.at(-1)).toContain(moved.number);
    expect(moved.items.map((i) => i.orderLineId)).toEqual([go.id]);
    expect(moved.tableName).toBe(tbl.name);
    expect(moved.orderNumber).toBe(child.number);
    expect(new Date(moved.createdAt).getTime()).toBe(new Date(before.createdAt).getTime());
    // Voiding the moved dish on the new bill cancels it on its own ticket.
    expect((await t.post(`/api/v1/orders/${child.id}/lines/${go.id}/void`).send({ reason: 'test' })).status).toBe(200);
    expect((await t.get('/api/v1/food/kitchen/tickets?view=history')).body.data.find((k) => k.id === moved.id).status).toBe('CANCELLED');
    await t.post(`/api/v1/orders/${child.id}/void`).send({ reason: 'test cleanup' });
    await t.post(`/api/v1/orders/${o.id}/void`).send({ reason: 'test cleanup' });
  });

  it('transfers the bill to another table, merges a second table in', async () => {
    const [t1, t2, t3] = floor[0].tables;
    const tr = await t.post(`/api/v1/food/tables/${t1.id}/transfer`).send({ toTableId: t2.id });
    expect(tr.status, JSON.stringify(tr.body)).toBe(200);
    const o3 = (await t.post(`/api/v1/food/tables/${t3.id}/open`).send({ guests: 2 })).body.data;
    await t.post(`/api/v1/orders/${o3.id}/lines`).send({ lines: [{ productId: naan.id, quantity: 2 }] });
    const m = await t.post(`/api/v1/food/tables/${t2.id}/merge`).send({ tableIds: [t3.id] });
    expect(m.status, JSON.stringify(m.body)).toBe(200);
    expect(m.body.data.subtotalCents).toBe(4200 + 600);
    const board = (await t.get('/api/v1/food/tables')).body.data[0].tables;
    expect(board.find((x) => x.id === t1.id).status).toBe('FREE');
    expect(board.find((x) => x.id === t3.id).status).toBe('FREE');
    expect(board.find((x) => x.id === t2.id).currentOrderId).toBe(order.id);
  });

  it('splits the bill by items and pays each part with different tenders; table is freed; stock follows the recipe', async () => {
    const o = (await t.get(`/api/v1/orders/${order.id}`)).body.data;
    const naanLines = o.lines.filter((l) => l.status === 'ACTIVE' && l.name === 'Butter Naan').map((l) => l.id);
    const sp = await t.post(`/api/v1/orders/${order.id}/split`).send({ lineIds: naanLines });
    expect(sp.status, JSON.stringify(sp.body)).toBe(201);
    const part2 = sp.body.data.split;
    expect(part2.subtotalCents).toBe(1800);
    const p2 = await t.post(`/api/v1/orders/${part2.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CARD', amountCents: part2.totalCents, cardLast4: '1111' }] });
    expect(p2.body.data.order.status).toBe('PAID');
    const main = sp.body.data.original;
    const half = Math.floor(main.totalCents / 2);
    await t.post(`/api/v1/orders/${main.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CASH', amountCents: half, tenderedCents: 5000 }] });
    const fin = await t.post(`/api/v1/orders/${main.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CARD', amountCents: main.totalCents - half, tipCents: 300 }] });
    expect(fin.body.data.order.status).toBe('PAID');
    expect(fin.body.data.order.tipCents).toBe(300);
    const board = (await t.get('/api/v1/food/tables')).body.data[0].tables;
    expect(board.every((x) => x.status === 'FREE')).toBe(true);
    const lv = await t.get('/api/v1/inventory/levels');
    expect(Number(lv.body.data.find((l) => l.productId === chicken.id).quantity)).toBe(9.5);
  });

  it('reservations: clash detection and seating opens the table', async () => {
    const tbl = floor[0].tables[4];
    const when = new Date(Date.now() + 2 * 3600000).toISOString();
    const r = await t.post('/api/v1/food/reservations').send({ guestName: 'Mehta family', partySize: 4, reservedFor: when, tableId: tbl.id });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const clash = await t.post('/api/v1/food/reservations').send({ guestName: 'Other', partySize: 2, reservedFor: new Date(Date.now() + 2.5 * 3600000).toISOString(), tableId: tbl.id });
    expect(clash.body.error.code).toBe('RESERVATION_CLASH');
    const seat = await t.post(`/api/v1/food/reservations/${r.body.data.id}/status`).send({ status: 'SEATED' });
    expect(seat.status, JSON.stringify(seat.body)).toBe(200);
    expect(seat.body.data.orderId).toBeTruthy();
    const board = (await t.get('/api/v1/food/tables')).body.data[0].tables;
    expect(board.find((x) => x.id === tbl.id).status).toBe('OCCUPIED');
  });

  it('waste log uses the recipe and the dashboard shows restaurant widgets', async () => {
    const w = await t.post('/api/v1/food/waste').send({ productId: curry.id, quantity: 1, reason: 'dropped plate' });
    expect(w.status, JSON.stringify(w.body)).toBe(201);
    expect(w.body.data.costCents).toBe(225);
    const d = await t.get('/api/v1/dashboard');
    expect(d.body.data.widgets.tables.OCCUPIED).toBe(1);
    expect(d.body.data.today.totals.orders).toBe(2);
  });
});

describe('Pub & bar: tabs and age checks', () => {
  it('requires an ID check before serving age-restricted drinks', async () => {
    const t = await registerTenant('PUB_BAR');
    const beer = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Lager', priceCents: 700, ageRestricted: 21 })).body.data;
    const tab = await t.post('/api/v1/food/tabs').send({ name: 'Jake (blue shirt)', cardLast4: '4242' });
    expect(tab.status, JSON.stringify(tab.body)).toBe(201);
    const blocked = await t.post(`/api/v1/orders/${tab.body.data.id}/lines`).send({ lines: [{ productId: beer.id, quantity: 1 }] });
    expect(blocked.body.error.code).toBe('ID_CHECK_REQUIRED');
    const young = await t.post('/api/v1/food/id-checks').send({ orderId: tab.body.data.id, method: 'scan', birthYear: new Date().getFullYear() - 19, passed: true });
    expect(young.status).toBe(201);
    expect((await t.post(`/api/v1/orders/${tab.body.data.id}/lines`).send({ lines: [{ productId: beer.id, quantity: 1 }] })).body.error.code).toBe('ID_CHECK_REQUIRED');
    await t.post('/api/v1/food/id-checks').send({ orderId: tab.body.data.id, method: 'scan', birthYear: 1990, passed: true });
    const ok = await t.post(`/api/v1/orders/${tab.body.data.id}/lines`).send({ lines: [{ productId: beer.id, quantity: 2 }] });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const tabs = await t.get('/api/v1/food/tabs');
    expect(tabs.body.data[0].totalCents).toBe(1400);
  });
});
