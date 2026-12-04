import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant, api } from '../helpers/api.js';
import { signMarketplace, verifyMarketplace } from '../../src/engines/retail/marketplace/marketplace.service.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });

describe('Supermarket round 3: delivery receiving, reorder, marketplace orders + picking, lanes report', () => {
  let t; let reg; let sup; let water; let bread; let eggs;
  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET');
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    const tax = await t.get('/api/v1/tax');
    await t.patch(`/api/v1/tax/rates/${tax.body.data.rates[0].id}`).send({ rate: 0 });
    sup = (await t.post('/api/v1/suppliers').send({ name: 'Bimbo Bakeries' })).body.data;
    water = (await t.post('/api/v1/catalog/products').send({ name: 'Water 1L', sku: 'WAT1', barcode: '0012000000133', priceCents: 100, costCents: 40, trackStock: true, openingStock: 2, lowStockThreshold: 6, reorderQty: 24 })).body.data;
    bread = (await t.post('/api/v1/catalog/products').send({ name: 'Bread', sku: 'BRD1', priceCents: 300, costCents: 150, trackStock: true, openingStock: 0, lowStockThreshold: 5 })).body.data;
    eggs = (await t.post('/api/v1/catalog/products').send({ name: 'Eggs', sku: 'EGG12', priceCents: 400, costCents: 250, trackStock: true, openingStock: 50, lowStockThreshold: 5 })).body.data;
  });

  it('receives a direct store delivery without a purchase order (stock + lot)', async () => {
    const r = await t.post('/api/v1/purchasing/receipts').set(idem(t)).send({ supplierId: sup.id, supplierInvoiceNo: 'DSD-77', lines: [{ productId: bread.id, quantity: 3, unitCostCents: 140, lotNumber: 'B1', expiresAt: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10) }] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const lv = (await t.get('/api/v1/inventory/levels')).body.data.find((x) => x.productId === bread.id);
    expect(lv.quantity).toBe(3);
  });

  it('suggests a reorder for low stock with the last supplier, and makes draft POs per supplier', async () => {
    const s = (await t.get('/api/v1/purchasing/reorder')).body.data;
    const w = s.find((x) => x.productId === water.id); const b = s.find((x) => x.productId === bread.id);
    expect(w).toMatchObject({ onHand: 2, suggestedQty: 24, supplierId: null, status: 'LOW' });
    expect(b).toMatchObject({ onHand: 3, supplierId: sup.id, supplierName: 'Bimbo Bakeries', unitCostCents: 140 });
    expect(b.suggestedQty).toBe(7); // no reorder qty: back to twice the alert level (10 - 3)
    expect(s.find((x) => x.productId === eggs.id)).toBeUndefined();
    // shelf-gap audit: any scanned item, even if not low
    const gap = (await t.get(`/api/v1/purchasing/reorder?productIds=${eggs.id}`)).body.data;
    expect(gap.map((x) => x.productId)).toEqual([eggs.id]);
    const other = (await t.post('/api/v1/suppliers').send({ name: 'Water Co' })).body.data;
    const r = await t.post('/api/v1/purchasing/reorder').send({ lines: [{ productId: water.id, supplierId: other.id, quantity: 24, unitCostCents: 40 }, { productId: bread.id, supplierId: sup.id, quantity: 7, unitCostCents: 140 }] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data).toHaveLength(2);
    const again = (await t.get('/api/v1/purchasing/reorder')).body.data.find((x) => x.productId === water.id);
    expect(again).toMatchObject({ onOrder: 24, suggestedQty: 0 });
    const po = (await t.get(`/api/v1/purchasing/orders/${r.body.data[0].id}`)).body.data;
    expect(po.status).toBe('draft');
  });

  it('signature helper: verifies, refuses tampering and stale timestamps', () => {
    const h = signMarketplace('s3cret', '{"a":1}');
    expect(verifyMarketplace('s3cret', '{"a":1}', h)).toBe(true);
    expect(verifyMarketplace('s3cret', '{"a":2}', h)).toBe(false);
    expect(verifyMarketplace('other', '{"a":1}', h)).toBe(false);
    expect(verifyMarketplace('s3cret', '{"a":1}', signMarketplace('s3cret', '{"a":1}', Math.floor(Date.now() / 1000) - 3600))).toBe(false);
  });

  let channel; let pick; let orderId;
  it('a marketplace channel takes signed orders in, once, as an ONLINE order with a pick list', async () => {
    const c = await t.post('/api/v1/retail/marketplace').send({ provider: 'instacart', name: 'Instacart', commissionRate: 10 });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    channel = c.body.data;
    expect(channel.secret).toMatch(/^whsec_/);
    expect((await t.get('/api/v1/retail/marketplace')).body.data[0].secret).toBeUndefined();
    const body = JSON.stringify({ id: 'IC-1001', customer: { name: 'Ann Online', phone: '+15550100' }, items: [{ barcode: '0012000000133', quantity: 2 }, { sku: 'EGG12', quantity: 3 }], notes: 'Leave at door' });
    const send = (b, sig) => api().post(channel.webhookPath).set('Content-Type', 'application/json').set('X-Abacco-Signature', sig).send(b);
    expect((await send(body, 't=1,v1=00')).status).toBe(401);
    const r = await send(body, signMarketplace(channel.secret, body));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.totalCents).toBe(1400);
    orderId = r.body.data.orderId;
    const dup = await send(body, signMarketplace(channel.secret, body));
    expect(dup.status).toBe(200);
    expect(dup.body.data).toMatchObject({ orderId, duplicate: true });
    const bad = JSON.stringify({ id: 'IC-1002', items: [{ sku: 'NOPE', quantity: 1 }] });
    const unknown = await send(bad, signMarketplace(channel.secret, bad));
    expect(unknown.status).toBe(422);
    expect(unknown.body.error.details.codes).toEqual(['NOPE']);
    const picks = (await t.get('/api/v1/retail/picking')).body.data;
    pick = picks.find((p) => p.orderId === orderId);
    expect(pick.order).toMatchObject({ channel: 'instacart', customerName: 'Ann Online', externalRef: 'IC-1001' });
    expect(pick.lines.map((l) => l.name).sort()).toEqual(['Eggs', 'Water 1L']);
  });

  it('a cashier cannot settle an ordinary bill as MARKETPLACE', async () => {
    const o = (await t.post('/api/v1/orders').send({ registerId: reg.id, lines: [{ productId: eggs.id, quantity: 1 }] })).body.data;
    const r = await t.post(`/api/v1/orders/${o.id}/payments`).set(idem(t)).send({ payments: [{ method: 'MARKETPLACE', amountCents: 400 }] });
    expect(r.body.error.code).toBe('PAYMENT_METHOD_DISABLED');
  });

  it('picking with a short pick, then hand-over settles the reduced bill with the marketplace and takes stock', async () => {
    const w = pick.lines.find((l) => l.name === 'Water 1L'); const e = pick.lines.find((l) => l.name === 'Eggs');
    expect((await t.post(`/api/v1/retail/picking/${pick.id}/handover`).send({})).body.error.code).toBe('PICK_NOT_DONE');
    await t.post(`/api/v1/retail/picking/${pick.id}/pick`).send({ orderLineId: w.orderLineId, pickedQty: 1 });
    await t.post(`/api/v1/retail/picking/${pick.id}/pick`).send({ orderLineId: e.orderLineId, pickedQty: 3 });
    const done = await t.post(`/api/v1/retail/picking/${pick.id}/complete`).send({});
    expect(done.body.data.shortLines.map((l) => l.name)).toEqual(['Water 1L']);
    const h = await t.post(`/api/v1/retail/picking/${pick.id}/handover`).send({});
    expect(h.status, JSON.stringify(h.body)).toBe(200);
    expect(h.body.data).toMatchObject({ totalCents: 1300, status: 'PAID', settledBy: 'instacart' });
    const o = (await t.get(`/api/v1/orders/${orderId}`)).body.data;
    expect(o.payments.map((p) => [p.method, p.amountCents, p.reference])).toEqual([['MARKETPLACE', 1300, 'instacart:IC-1001']]);
    const lv = (await t.get('/api/v1/inventory/levels')).body.data;
    expect(lv.find((x) => x.productId === eggs.id).quantity).toBe(47);
    expect(lv.find((x) => x.productId === water.id).quantity).toBe(1);
  });

  it('lanes report: bills, items and items per minute by register and cashier', async () => {
    await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: eggs.id, quantity: 2 }, { productId: bread.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 1100, tenderedCents: 1100 }] });
    await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: eggs.id, quantity: 1 }], payments: [{ method: 'CARD', amountCents: 400 }] });
    const r = await t.get('/api/v1/retail/reports/lanes');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const lane = r.body.data.lanes.find((x) => x.name === reg.name);
    expect(lane).toMatchObject({ bills: 2, items: 4, itemsPerBill: 2, avgBillCents: 750 });
    expect(lane.itemsPerMinute).toBeGreaterThan(0);
    expect(r.body.data.cashiers[0]).toMatchObject({ name: 'Owner Test', bills: 2 });
    expect(r.body.data.totals.bills).toBe(2); // the marketplace order is not a lane sale
    expect(r.body.data.totals.itemsPerMinute).toBe(lane.itemsPerMinute);
  });

  it('lanes report: a till sale sent without a register counts on the register whose cash session took it', async () => {
    const o = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ lines: [{ productId: eggs.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 400, tenderedCents: 500 }] });
    expect(o.status, JSON.stringify(o.body)).toBe(201);
    const r = await t.get('/api/v1/retail/reports/lanes');
    expect(r.body.data.lanes.map((x) => x.name)).toEqual([reg.name]);
    expect(r.body.data.lanes[0].bills).toBe(3);
  });
});
