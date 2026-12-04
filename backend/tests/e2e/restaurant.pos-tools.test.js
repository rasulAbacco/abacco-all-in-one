import { describe, expect, it, beforeAll } from 'vitest';
import { login, registerTenant } from '../helpers/api.js';

const ok = (r, status = 200) => expect(r.status, JSON.stringify(r.body)).toBe(status);
const live = (o) => o.lines.filter((l) => l.status === 'ACTIVE');

/** POS tools on the restaurant Table View: kitchen picker, customer on the bill, KOT search, move items / KOT. */
describe('Restaurant POS tools (API)', () => {
  let t; let tables; let kitchen; let bar; let expo; let mains; let curry; let naan; let lassi;
  beforeAll(async () => {
    t = await registerTenant('RESTAURANT');
    tables = (await t.get('/api/v1/food/tables')).body.data.flatMap((a) => a.tables);
    const st = (await t.get('/api/v1/food/kitchen/stations')).body.data;
    kitchen = st.find((s) => s.kind === 'kitchen'); bar = st.find((s) => s.kind === 'bar');
    expo = (await t.post('/api/v1/food/kitchen/stations').send({ name: 'Pass', kind: 'expo' })).body.data;
    mains = (await t.post('/api/v1/catalog/categories').send({ name: 'Curries' })).body.data;
    curry = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Dal', categoryId: mains.id, priceCents: 1000 })).body.data;
    naan = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Naan', categoryId: mains.id, priceCents: 300 })).body.data;
    lassi = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Lassi', categoryId: mains.id, priceCents: 400 })).body.data;
  });

  let a; // bill on the first table
  it('the POS can send an item to a chosen kitchen station; unknown or expo stations are refused', async () => {
    a = (await t.post(`/api/v1/food/tables/${tables[0].id}/open`).send({ guests: 2 })).body.data;
    const add = await t.post(`/api/v1/orders/${a.id}/lines`).send({ sendToKitchen: true, lines: [
      { productId: curry.id, quantity: 1 }, { productId: naan.id, quantity: 2 }, { productId: lassi.id, quantity: 1, stationId: bar.id },
    ] });
    ok(add);
    const board = (await t.get('/api/v1/food/kitchen/tickets')).body.data.filter((k) => k.orderId === a.id);
    expect(board.find((k) => k.stationId === bar.id).items.map((i) => i.name)).toEqual(['Lassi']);
    expect(board.find((k) => k.stationId === kitchen.id).items).toHaveLength(2);
    expect((await t.post(`/api/v1/orders/${a.id}/lines`).send({ lines: [{ productId: naan.id, quantity: 1, stationId: expo.id }] })).body.error.code).toBe('ROUTE_TO_EXPO');
    expect((await t.post(`/api/v1/orders/${a.id}/lines`).send({ lines: [{ productId: naan.id, quantity: 1, stationId: '00000000-0000-7000-8000-000000000000' }] })).status).toBe(404);
  });

  it('a customer can be put on the bill from the ticket', async () => {
    const c = await t.post('/api/v1/customers').send({ name: 'Asha Rao', phone: '+15550101' });
    ok(c, 201);
    const found = await t.get('/api/v1/customers').query({ q: 'asha' });
    expect(found.body.data.map((x) => x.id)).toContain(c.body.data.id);
    const u = await t.patch(`/api/v1/orders/${a.id}`).send({ customerId: c.body.data.id, customerName: 'Asha Rao', customerPhone: '+15550101' });
    ok(u);
    expect(u.body.data).toMatchObject({ customerId: c.body.data.id, customerName: 'Asha Rao' });
  });

  it('KOT search finds a ticket by its number and says which bill and table it belongs to', async () => {
    const tk = (await t.get('/api/v1/food/kitchen/tickets')).body.data.find((k) => k.orderId === a.id && k.stationId === bar.id);
    const r = await t.get('/api/v1/food/kitchen/tickets/find').query({ q: tk.number.slice(-3) });
    ok(r);
    expect(r.body.data.find((x) => x.id === tk.id)).toMatchObject({ orderId: a.id, tableName: tables[0].name, stationName: bar.name });
    expect((await t.get('/api/v1/food/kitchen/tickets/find')).status).toBe(422);
    const mine = (await t.get('/api/v1/food/kitchen/tickets/find').query({ orderId: a.id })).body.data;
    expect(mine.map((x) => x.stationId).sort()).toEqual([kitchen.id, bar.id].sort());
  });

  it('moves single items to a free table (new bill) and a whole KOT to a running table; totals and KDS follow', async () => {
    const before = (await t.get(`/api/v1/orders/${a.id}`)).body.data;
    const naanLine = live(before).find((l) => l.name === 'Naan');
    const mv = await t.post(`/api/v1/food/orders/${a.id}/move-items`).send({ toTableId: tables[1].id, lineIds: [naanLine.id] });
    ok(mv);
    const { source, target } = mv.body.data;
    expect(target.tableId).toBe(tables[1].id);
    expect(live(target).map((l) => l.name)).toEqual(['Naan']);
    expect(Number(source.subtotalCents) + Number(target.subtotalCents)).toBe(Number(before.subtotalCents));
    // The kitchen ticket keeps the dal, so it gets a note about the naan instead of moving.
    const kt = (await t.get('/api/v1/food/kitchen/tickets')).body.data.find((k) => k.orderId === a.id && k.stationId === kitchen.id);
    expect(kt.notes.join(' ')).toContain(`Moved to table ${tables[1].name}`);
    const floor = (await t.get('/api/v1/food/tables')).body.data.flatMap((x) => x.tables);
    expect(floor.find((x) => x.id === tables[1].id)).toMatchObject({ status: 'OCCUPIED', currentOrderId: target.id });

    // Whole bar KOT (the lassi) moves to the running table 2: the ticket follows the bill.
    const barKot = (await t.get('/api/v1/food/kitchen/tickets')).body.data.find((k) => k.orderId === a.id && k.stationId === bar.id);
    const mv2 = await t.post(`/api/v1/food/orders/${a.id}/move-items`).send({ toTableId: tables[1].id, ticketId: barKot.id });
    ok(mv2);
    expect(mv2.body.data.target.id).toBe(target.id);
    expect(live(mv2.body.data.target).map((l) => l.name).sort()).toEqual(['Lassi', 'Naan']);
    expect(mv2.body.data.movedTickets).toEqual([barKot.number]);
    const moved = (await t.get('/api/v1/food/kitchen/tickets/find').query({ q: barKot.number })).body.data[0];
    expect(moved).toMatchObject({ orderId: target.id, tableName: tables[1].name });
  });

  it('refuses to move every item, onto the same table, or with nothing chosen', async () => {
    const o = (await t.get(`/api/v1/orders/${a.id}`)).body.data;
    expect((await t.post(`/api/v1/food/orders/${a.id}/move-items`).send({ toTableId: tables[2].id, lineIds: live(o).map((l) => l.id) })).body.error.code).toBe('MOVE_ALL_ITEMS');
    await t.post(`/api/v1/orders/${a.id}/lines`).send({ lines: [{ productId: naan.id, quantity: 1 }] });
    const o2 = (await t.get(`/api/v1/orders/${a.id}`)).body.data;
    expect((await t.post(`/api/v1/food/orders/${a.id}/move-items`).send({ toTableId: tables[0].id, lineIds: [live(o2)[0].id] })).body.error.code).toBe('MOVE_SAME_TABLE');
    expect((await t.post(`/api/v1/food/orders/${a.id}/move-items`).send({ toTableId: tables[2].id })).status).toBe(422);
  });

  it('a cashier sees the table view and can seat a table, but cannot move items or edit the floor plan', async () => {
    const roles = (await t.get('/api/v1/roles')).body.data;
    const email = `cashier${Date.now()}@test.abacco`;
    ok(await t.post('/api/v1/users').send({ name: 'Cash Ier', email, password: 'Cashier!234x', roleId: roles.find((r) => r.key === 'CASHIER').id, mustChangePassword: false }), 201);
    const cashier = await login(email, 'Cashier!234x', t.businessId);
    const floor = await cashier.get('/api/v1/food/tables');
    ok(floor);
    const free = floor.body.data.flatMap((x) => x.tables).find((x) => x.status === 'FREE');
    const seat = await cashier.post(`/api/v1/food/tables/${free.id}/open`).send({ guests: 2 });
    ok(seat, 201);
    expect((await cashier.get('/api/v1/food/kitchen/stations')).status).toBe(200);
    expect((await cashier.post(`/api/v1/food/orders/${seat.body.data.id}/move-items`).send({ toTableId: tables[0].id, lineIds: [free.id] })).status).toBe(403);
    expect((await cashier.post('/api/v1/food/tables').send({ name: 'X', areaId: floor.body.data[0].id })).status).toBe(403);
  });
});
