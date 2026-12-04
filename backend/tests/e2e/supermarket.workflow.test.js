import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant } from '../helpers/api.js';
import { gs1CheckDigit } from '../../src/shared/utils/barcode.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const scaleLabel = (plu, cents) => { const base = `2${plu.padStart(5, '0')}0${String(cents).padStart(5, '0')}`; return base + gs1CheckDigit(base); };

describe('Supermarket end-to-end: register → scan/scale → hold → split tender → return/exchange → Z report → close', () => {
  let t; let reg; let session; let milk; let bananas; let chips; let sale;
  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET');
    const tax = await t.get('/api/v1/tax');
    await t.patch(`/api/v1/tax/rates/${tax.body.data.rates[0].id}`).send({ rate: 5 });
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
  });

  it('is provisioned with departments; products with barcode, PLU (by weight) and quick keys', async () => {
    const cats = (await t.get('/api/v1/catalog/categories')).body.data;
    expect(cats.map((c) => c.name)).toContain('Dairy & Eggs');
    const dairy = cats.find((c) => c.name === 'Dairy & Eggs');
    milk = (await t.post('/api/v1/catalog/products').send({ name: 'Whole Milk', categoryId: dairy.id, barcode: '036000291452', priceCents: 400, costCents: 280, openingStock: 12, lowStockThreshold: 10, isQuickKey: true })).body.data;
    bananas = (await t.post('/api/v1/catalog/products').send({ name: 'Bananas', plu: '4011', unit: 'kg', soldByWeight: true, priceCents: 150, costCents: 70, openingStock: 30 })).body.data;
    chips = (await t.post('/api/v1/catalog/products').send({ name: 'Chips', sku: 'CHIPS1', priceCents: 300, costCents: 150, openingStock: 20 })).body.data;
    const pos = await t.get('/api/v1/catalog/pos');
    expect(pos.status, JSON.stringify(pos.body)).toBe(200);
  });

  it('opens the register for the shift', async () => {
    const r = await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 20000 });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    session = r.body.data;
  });

  it('scans: UPC-A finds the EAN-13 product, scale label gives the weight, SKU works', async () => {
    const upc = await t.get('/api/v1/catalog/lookup?code=0036000291452');
    expect(upc.status, JSON.stringify(upc.body)).toBe(200);
    expect(upc.body.data.product.id).toBe(milk.id);
    const lbl = await t.get(`/api/v1/catalog/lookup?code=${scaleLabel('4011', 345)}`);
    expect(lbl.status, JSON.stringify(lbl.body)).toBe(200);
    expect(lbl.body.data.product.id).toBe(bananas.id);
    expect(lbl.body.data.quantity).toBe(2.3);
    expect((await t.get('/api/v1/catalog/lookup?code=CHIPS1')).body.data.product.id).toBe(chips.id);
    expect((await t.get('/api/v1/catalog/lookup?code=999999')).status).toBe(404);
  });

  it('holds one customer’s bill and serves the next, then resumes', async () => {
    const held = (await t.post('/api/v1/orders').send({ registerId: reg.id, lines: [{ productId: chips.id, quantity: 2 }], holdLabel: 'Forgot wallet' })).body.data;
    expect(held.status).toBe('HELD');
    const r = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: milk.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 420, tenderedCents: 500 }] });
    expect(r.body.data.changeCents).toBe(80);
    const list = await t.get('/api/v1/orders?status=HELD');
    expect(list.body.data.map((o) => o.id)).toContain(held.id);
    expect((await t.post(`/api/v1/orders/${held.id}/resume`)).body.data.status).toBe('OPEN');
    const pay = await t.post(`/api/v1/orders/${held.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CARD', amountCents: 630, reference: 'CARD-REF-1' }] });
    expect(pay.body.data.order.status).toBe('PAID');
  });

  it('big basket: weighed item + split tender (card + cash) and low stock alert', async () => {
    const r = await t.post('/api/v1/orders/checkout').set(idem(t)).send({
      registerId: reg.id,
      lines: [{ productId: milk.id, quantity: 3 }, { productId: bananas.id, quantity: 2.3 }, { productId: chips.id, quantity: 1 }],
      payments: [{ method: 'CARD', amountCents: 1000, cardLast4: '4242' }, { method: 'CASH', amountCents: 1000, tenderedCents: 2000 }],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    sale = r.body.data.order;
    // 3*400 + round(2.3*150)=345 + 300 = 1845 ; tax 5% = 92.25 → 92 ; total 1937
    expect(sale.subtotalCents).toBe(1845);
    expect(sale.totalCents).toBe(1937);
    expect(r.body.data.changeCents).toBe(2000 - 937);
    const notes = await t.get('/api/v1/notifications');
    expect(notes.body.data.some((n) => n.type === 'stock.low')).toBe(true);
  });

  it('returns one milk to cash and exchanges chips for milk', async () => {
    const milkLine = sale.lines.find((l) => l.productId === milk.id);
    const ret = await t.post(`/api/v1/orders/${sale.id}/refunds`).set(idem(t)).send({ lines: [{ orderLineId: milkLine.id, quantity: 1 }], reason: 'leaking', method: 'CASH', restock: false });
    expect(ret.status, JSON.stringify(ret.body)).toBe(201);
    expect(ret.body.data.amountCents).toBe(420);
    const chipsLine = sale.lines.find((l) => l.productId === chips.id);
    const ex = await t.post(`/api/v1/orders/${sale.id}/exchange`).set(idem(t)).send({ returnLines: [{ orderLineId: chipsLine.id, quantity: 1 }], newLines: [{ productId: milk.id, quantity: 1 }], reason: 'changed mind', registerId: reg.id });
    expect(ex.status, JSON.stringify(ex.body)).toBe(201);
    expect(ex.body.data.balanceDueCents).toBe(420 - 315);
    const due = await t.post(`/api/v1/orders/${ex.body.data.newOrder.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CASH', amountCents: 105 }] });
    expect(due.body.data.order.status).toBe('PAID');
  });

  it('price change batch updates prices and returns shelf labels', async () => {
    const pc = await t.post('/api/v1/retail/price-changes').send({ lines: [{ productId: chips.id, newPriceCents: 350 }] });
    expect(pc.status, JSON.stringify(pc.body)).toBe(201);
    const ap = await t.post(`/api/v1/retail/price-changes/${pc.body.data.id}/apply`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    expect(ap.body.data.labels[0].priceText).toBe('USD 3.50');
    expect((await t.post(`/api/v1/retail/price-changes/${pc.body.data.id}/apply`)).body.error.code).toBe('PRICE_CHANGE_DONE');
    const hist = await t.get(`/api/v1/catalog/products/${chips.id}/price-history`);
    expect(hist.body.data[0].newPriceCents).toBe(350);
  });

  it('daily Z report, profitability and register close with over/short', async () => {
    const z = await t.get('/api/v1/retail/reports/daily');
    expect(z.status, JSON.stringify(z.body)).toBe(200);
    expect(z.body.data.totals.orders).toBe(4);
    expect(z.body.data.byPayment.map((p) => p.method).sort()).toEqual(['CARD', 'CASH', 'EXCHANGE']);
    const prof = await t.get('/api/v1/reports/products');
    expect(prof.body.data.find((p) => p.name === 'Whole Milk').profitCents).toBeGreaterThan(0);
    // Returned units leave both the quantity and the amount (one chips exchanged, one milk returned), so the amount
    // stays quantity × price instead of showing fewer units at the full, pre-return amount.
    const row = (n) => prof.body.data.find((p) => p.name === n);
    expect(row('Chips').netCents).toBe(row('Chips').quantity * 300);
    expect(row('Whole Milk').netCents).toBe(row('Whole Milk').quantity * 400);
    expect(row('Whole Milk').costCents).toBe(row('Whole Milk').quantity * 280);
    const rep = await t.get(`/api/v1/cash/sessions/${session.id}/report`);
    const expected = rep.body.data.summary.expectedCashCents;
    // cash: float + exact cash + cash part of split tender (937 of 1937) - cash refund + exchange top-up
    expect(expected).toBe(20000 + 420 + 937 - 420 + 105);
    const close = await t.post(`/api/v1/cash/sessions/${session.id}/close`).set(idem(t)).send({ countedCashCents: expected, denominations: { 10000: 2, 1000: 1, 25: 1, 10: 1, 5: 1, 1: 2 } });
    expect(close.status, JSON.stringify(close.body)).toBe(200);
    expect(close.body.data.overShortCents).toBe(0);
  });
});

describe('Other retail platforms (basic)', () => {
  it('hardware service job: received → ready → billed', async () => {
    const t = await registerTenant('HARDWARE_STORE');
    const j = await t.post('/api/v1/retail/service-jobs').send({ customerName: 'Bob', title: 'Sharpen mower blade', quoteCents: 1500 });
    expect(j.status, JSON.stringify(j.body)).toBe(201);
    await t.patch(`/api/v1/retail/service-jobs/${j.body.data.id}`).send({ status: 'in_progress' });
    await t.patch(`/api/v1/retail/service-jobs/${j.body.data.id}`).send({ status: 'ready' });
    const b = await t.post(`/api/v1/retail/service-jobs/${j.body.data.id}/bill`).send({});
    expect(b.status, JSON.stringify(b.body)).toBe(201);
    expect(b.body.data.subtotalCents).toBe(1500);
  });

  it('sports trade-in issues store credit usable at the till', async () => {
    const t = await registerTenant('SPORTS_STORE');
    const ti = await t.post('/api/v1/retail/trade-ins').send({ itemDescription: 'Used cricket bat', condition: 'good', creditCents: 2000, resalePriceCents: 3500 });
    expect(ti.status, JSON.stringify(ti.body)).toBe(201);
    const ball = (await t.post('/api/v1/catalog/products').send({ name: 'Ball', priceCents: 1500, openingStock: 5 })).body.data;
    const r = await t.post('/api/v1/orders/checkout').set('Idempotency-Key', t.idem()).send({ lines: [{ productId: ball.id, quantity: 1 }], payments: [{ method: 'STORE_CREDIT', amountCents: 1500, giftCardCode: ti.body.data.creditCode }] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const gc = await t.get(`/api/v1/payments/gift-cards/${ti.body.data.creditCode}`);
    expect(gc.body.data.balanceCents).toBe(500);
  });

  it('fruits & vegetables: produce receiving and spoilage shrink report', async () => {
    const t = await registerTenant('FRUITS_VEGGIES');
    const mango = (await t.post('/api/v1/catalog/products').send({ name: 'Mango', unit: 'kg', soldByWeight: true, priceCents: 500 })).body.data;
    const rc = await t.post('/api/v1/retail/produce/receive').send({ productId: mango.id, quantity: 50, costCents: 10000, grade: 'A', origin: 'Ratnagiri' });
    expect(rc.status, JSON.stringify(rc.body)).toBe(201);
    await t.post('/api/v1/retail/produce/spoilage').send({ productId: mango.id, quantity: 5, reason: 'overripe' });
    const rep = await t.get('/api/v1/retail/produce/report');
    expect(rep.body.data.rows[0].shrinkPercent).toBe(10);
    expect(rep.body.data.spoiledCostCents).toBe(1000);
  });
});
