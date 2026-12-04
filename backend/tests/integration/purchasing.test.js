import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant, login } from '../helpers/api.js';

describe('purchasing: suppliers, purchase order lifecycle and receiving', () => {
  let t; let other; let clerk; let rice; let oil; let supplier; let po;
  const level = async (id) => Number((await t.get('/api/v1/inventory/levels')).body.data.find((l) => l.productId === id).quantity);

  beforeAll(async () => {
    t = await registerTenant('RESTAURANT');
    other = await registerTenant('RESTAURANT');
    rice = (await t.post('/api/v1/catalog/products').send({ name: 'Basmati rice', kind: 'INGREDIENT', unit: 'kg', priceCents: 0, costCents: 100, openingStock: 10 })).body.data;
    oil = (await t.post('/api/v1/catalog/products').send({ name: 'Sunflower oil', kind: 'INGREDIENT', unit: 'l', priceCents: 0, costCents: 200, openingStock: 0 })).body.data;
    const roles = (await t.get('/api/v1/roles')).body.data;
    const email = `clerk${Date.now()}@test.abacco`;
    await t.post('/api/v1/users').send({ name: 'Stock Clerk', email, password: 'Clerk!234xyz', roleId: roles.find((r) => r.key === 'STOCK_CLERK').id, mustChangePassword: false });
    clerk = await login(email, 'Clerk!234xyz', t.businessId);
  });

  it('manages suppliers with unique names and open-order counts', async () => {
    const s = await t.post('/api/v1/suppliers').send({ name: 'Metro Wholesale', phone: '+911234567890', email: '', paymentTerms: 'Net 15' });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    supplier = s.body.data;
    expect(supplier.email).toBeNull();
    const dup = await t.post('/api/v1/suppliers').send({ name: 'metro wholesale' });
    expect(dup.status).toBe(409);
    const list = await t.get('/api/v1/suppliers');
    expect(list.body.data.find((x) => x.id === supplier.id).openOrders).toBe(0);
  });

  it('creates a draft PO with per-line GST and edits it', async () => {
    const r = await t.post('/api/v1/purchasing/orders').send({ supplierId: supplier.id, expectedAt: '2026-12-05', reference: 'WEEK49', lines: [
      { productId: rice.id, quantity: 20, unitCostCents: 9000, taxRate: 5 },
      { productId: oil.id, quantity: 10, unitCostCents: 15000, taxRate: 18 },
    ] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    po = r.body.data;
    expect(po.status).toBe('draft');
    expect(po.subtotalCents).toBe(330000);
    expect(po.taxCents).toBe(9000 + 27000);
    expect(po.totalCents).toBe(366000);
    expect(po.lines.find((l) => l.productId === rice.id)).toMatchObject({ unit: 'kg', taxRate: 5, taxCents: 9000 });
    expect(po.actions).toMatchObject({ edit: true, approve: true, receive: false });

    const stale = await t.patch(`/api/v1/purchasing/orders/${po.id}`).send({ version: po.version + 5, notes: 'x' });
    expect(stale.status).toBe(409);
    const e = await t.patch(`/api/v1/purchasing/orders/${po.id}`).send({ version: po.version, lines: [
      { productId: rice.id, quantity: 25, unitCostCents: 9000, taxRate: 5 },
      { productId: oil.id, quantity: 10, unitCostCents: 15000, taxRate: 18 },
    ] });
    expect(e.status, JSON.stringify(e.body)).toBe(200);
    po = e.body.data;
    expect(po.subtotalCents).toBe(375000);
  });

  it('cannot receive a draft; approve and send it; then it is locked for editing', async () => {
    const early = await t.post(`/api/v1/purchasing/orders/${po.id}/receive`).set('Idempotency-Key', t.idem()).send({ lines: [{ poLineId: po.lines[0].id, quantity: 1 }] });
    expect(early.status).toBe(422);
    expect((await t.post(`/api/v1/purchasing/orders/${po.id}/send`)).status).toBe(422);
    const a = await t.post(`/api/v1/purchasing/orders/${po.id}/approve`);
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    const s = await t.post(`/api/v1/purchasing/orders/${po.id}/send`);
    expect(s.status, JSON.stringify(s.body)).toBe(200);
    expect(s.body.data.status).toBe('ordered');
    expect(s.body.data.sentAt).toBeTruthy();
    const edit = await t.patch(`/api/v1/purchasing/orders/${po.id}`).send({ version: s.body.data.version, notes: 'late' });
    expect(edit.status).toBe(422);
    po = s.body.data;
  });

  it('receives part of the order into stock, idempotently, and updates cost', async () => {
    const riceLine = po.lines.find((l) => l.productId === rice.id);
    const key = t.idem();
    const body = { supplierInvoiceNo: 'INV-77', lines: [{ poLineId: riceLine.id, quantity: 15, unitCostCents: 9200, lotNumber: 'R-1', expiresAt: '2027-06-01' }] };
    const r1 = await clerk.post(`/api/v1/purchasing/orders/${po.id}/receive`).set('Idempotency-Key', key).send(body);
    expect(r1.status, JSON.stringify(r1.body)).toBe(201);
    const r2 = await clerk.post(`/api/v1/purchasing/orders/${po.id}/receive`).set('Idempotency-Key', key).send(body);
    expect(r2.status).toBe(201);
    expect(await level(rice.id)).toBe(25);
    const d = (await t.get(`/api/v1/purchasing/orders/${po.id}`)).body.data;
    expect(d.status).toBe('partial');
    expect(d.receipts).toHaveLength(1);
    expect(d.movements).toHaveLength(1);
    expect(d.movements[0]).toMatchObject({ type: 'PURCHASE', quantity: 15, balanceAfter: 25 });
    expect(d.lines.find((l) => l.id === riceLine.id)).toMatchObject({ receivedQty: 15, remainingQty: 10 });
    expect(d.actions.cancel).toBe(false);
    const prod = (await t.get(`/api/v1/catalog/products/${rice.id}`)).body.data;
    expect(Number(prod.costCents)).toBe(9200);
  });

  it('rejects over-receiving and cancelling after goods arrived', async () => {
    const riceLine = po.lines.find((l) => l.productId === rice.id);
    const over = await clerk.post(`/api/v1/purchasing/orders/${po.id}/receive`).set('Idempotency-Key', t.idem()).send({ lines: [{ poLineId: riceLine.id, quantity: 11 }] });
    expect(over.status).toBe(422);
    expect(over.body.error.code).toBe('PO_OVER_RECEIVE');
    const c = await t.post(`/api/v1/purchasing/orders/${po.id}/cancel`).send({ reason: 'Changed mind' });
    expect(c.status).toBe(422);
  });

  it('receives the rest, marks it received and closes it', async () => {
    const d = (await t.get(`/api/v1/purchasing/orders/${po.id}`)).body.data;
    const r = await t.post(`/api/v1/purchasing/orders/${po.id}/receive`).set('Idempotency-Key', t.idem()).send({ lines: d.lines.map((l) => ({ poLineId: l.id, quantity: l.remainingQty })) });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.order.status).toBe('received');
    expect(await level(oil.id)).toBe(10);
    const cl = await t.post(`/api/v1/purchasing/orders/${po.id}/close`).send({ note: 'All in' });
    expect(cl.status, JSON.stringify(cl.body)).toBe(200);
    expect(cl.body.data.status).toBe('closed');
  });

  it('cancels an unreceived order with a reason, and blocks supplier delete while orders are open', async () => {
    const p = (await t.post('/api/v1/purchasing/orders').send({ supplierId: supplier.id, lines: [{ productId: oil.id, quantity: 1, unitCostCents: 100 }] })).body.data;
    const del = await t.delete(`/api/v1/suppliers/${supplier.id}`);
    expect(del.status).toBe(422);
    expect((await t.post(`/api/v1/purchasing/orders/${p.id}/cancel`).send({})).status).toBe(422);
    const c = await t.post(`/api/v1/purchasing/orders/${p.id}/cancel`).send({ reason: 'Ordered by phone instead' });
    expect(c.status, JSON.stringify(c.body)).toBe(200);
    expect(c.body.data).toMatchObject({ status: 'cancelled', statusNote: 'Ordered by phone instead' });
    const sum = await t.get('/api/v1/purchasing/orders/summary');
    expect(sum.body.data.cancelled.count).toBe(1);
    const filtered = await t.get('/api/v1/purchasing/orders?status=closed,cancelled');
    expect(filtered.body.data).toHaveLength(2);
  });

  it('enforces permissions and tenant isolation', async () => {
    expect((await clerk.post('/api/v1/purchasing/orders').send({ supplierId: supplier.id, lines: [{ productId: rice.id, quantity: 1, unitCostCents: 1 }] })).status).toBe(403);
    expect((await clerk.post(`/api/v1/purchasing/orders/${po.id}/approve`)).status).toBe(403);
    expect((await other.get(`/api/v1/purchasing/orders/${po.id}`)).status).toBe(404);
    expect((await other.post(`/api/v1/purchasing/orders/${po.id}/receive`).set('Idempotency-Key', other.idem()).send({ lines: [{ poLineId: po.lines[0].id, quantity: 1 }] })).status).toBe(404);
    expect((await other.post('/api/v1/purchasing/orders').send({ supplierId: supplier.id, lines: [{ productId: rice.id, quantity: 1, unitCostCents: 1 }] })).status).toBe(404);
  });
});
