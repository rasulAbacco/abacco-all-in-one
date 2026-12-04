import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });

describe('US grocery: EBT tenders, deposit / bag-fee items, SNAP cap, basket and hourly reports', () => {
  let t; let reg; let bread; let soap;
  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET'); // registration defaults to a US store (USD)
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    const tax = await t.get('/api/v1/tax');
    await t.patch(`/api/v1/tax/rates/${tax.body.data.rates[0].id}`).send({ rate: 0 });
    bread = (await t.post('/api/v1/catalog/products').send({ name: 'Bread', sku: 'BREAD1', priceCents: 500, attributes: { snap: true } })).body.data;
    soap = (await t.post('/api/v1/catalog/products').send({ name: 'Soap', sku: 'SOAP1', priceCents: 300 })).body.data;
  });

  it('takes EBT SNAP and EBT cash, and has no UPI', async () => {
    const m = (await t.get('/api/v1/payments/methods')).body.data;
    const methods = m.map((x) => x.method);
    expect(methods).toEqual(expect.arrayContaining(['EBT_SNAP', 'EBT_CASH', 'CASH', 'CARD']));
    expect(methods).not.toContain('UPI');
    expect(m.find((x) => x.method === 'EBT_SNAP').label).toBe('EBT SNAP');
  });

  it('is set up with bottle deposit and bag fee items, untaxed and not stock-tracked', async () => {
    const list = (await t.get('/api/v1/catalog/products?limit=200')).body.data;
    const by = Object.fromEntries(list.filter((p) => p.attributes?.role).map((p) => [p.sku, p]));
    expect(Object.keys(by).sort()).toEqual(['BAGFEE', 'DEP05', 'DEP10']);
    expect(by.DEP05).toMatchObject({ priceCents: 5, trackStock: false });
    expect(by.DEP05.attributes.role).toBe('deposit');
    expect(by.BAGFEE.attributes.role).toBe('fee');
    const scan = await t.get('/api/v1/catalog/lookup?code=DEP10');
    expect(scan.body.data.product.taxRates).toEqual([]);
  });

  it('caps EBT SNAP at the SNAP-eligible items', async () => {
    const over = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: bread.id, quantity: 1 }, { productId: soap.id, quantity: 1 }], payments: [{ method: 'EBT_SNAP', amountCents: 800 }] });
    expect(over.status, JSON.stringify(over.body)).toBe(422);
    expect(over.body.error.code).toBe('SNAP_LIMIT');
    expect(over.body.error.details.maxCents).toBe(500);
    const ok = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: bread.id, quantity: 1 }, { productId: soap.id, quantity: 1 }], payments: [{ method: 'EBT_SNAP', amountCents: 500 }, { method: 'CASH', amountCents: 300, tenderedCents: 300 }] });
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(ok.body.data.order.status).toBe('PAID');
    const none = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: soap.id, quantity: 1 }], payments: [{ method: 'EBT_SNAP', amountCents: 300 }] });
    expect(none.status).toBe(422);
    expect(none.body.error.message).toMatch(/SNAP-eligible/);
  });

  it('a second SNAP tender on the same bill only gets what is left', async () => {
    const held = (await t.post('/api/v1/orders').send({ registerId: reg.id, lines: [{ productId: bread.id, quantity: 2 }, { productId: soap.id, quantity: 1 }] })).body.data;
    expect((await t.post(`/api/v1/orders/${held.id}/payments`).set(idem(t)).send({ payments: [{ method: 'EBT_SNAP', amountCents: 600 }] })).status).toBe(200);
    const more = await t.post(`/api/v1/orders/${held.id}/payments`).set(idem(t)).send({ payments: [{ method: 'EBT_SNAP', amountCents: 500 }] });
    expect(more.status).toBe(422);
    expect(more.body.error.details.maxCents).toBe(400);
    const rest = await t.post(`/api/v1/orders/${held.id}/payments`).set(idem(t)).send({ payments: [{ method: 'EBT_SNAP', amountCents: 400 }, { method: 'CARD', amountCents: 300 }] });
    expect(rest.body.data.order.status).toBe('PAID');
  });

  it('sales report has basket size and sales by hour', async () => {
    const r = (await t.get('/api/v1/reports/sales')).body.data;
    expect(r.totals.orders).toBe(2);
    expect(r.basket.unitsPerBill).toBe(2.5); // (2 + 3) / 2
    expect(r.basket.linesPerBill).toBe(2);
    expect(r.byHour.reduce((s, h) => s + h.orders, 0)).toBe(2);
    expect(r.byHour.reduce((s, h) => s + Number(h.netCents), 0)).toBe(800 + 1300);
    expect(r.byPayment.map((p) => p.method).sort()).toEqual(['CARD', 'CASH', 'EBT_SNAP']);
  });
});
