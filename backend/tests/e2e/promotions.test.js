import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });

describe('Promotions and coupons: priced on the server, shown on the bill, offline copy for the till', () => {
  let t; let reg; let cola; let chips; let soap; let milk; let cust;
  const product = async (name, priceCents, extra = {}) => (await t.post('/api/v1/catalog/products').send({ name, sku: name.toUpperCase().replace(/\W/g, ''), priceCents, ...extra })).body.data;
  const checkout = (lines, more = {}) => t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines, payments: [], ...more });

  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET');
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    const tax = await t.get('/api/v1/tax');
    await t.patch(`/api/v1/tax/rates/${tax.body.data.rates[0].id}`).send({ rate: 0 });
    cola = await product('Cola', 249); chips = await product('Chips', 199); soap = await product('Soap', 500); milk = await product('Milk', 400);
    cust = (await t.post('/api/v1/customers').send({ name: 'Member Mia' })).body.data;
  });

  it('validates each promotion type', async () => {
    expect((await t.post('/api/v1/promotions').send({ name: 'No items', type: 'TPR', priceCents: 100 })).status).toBe(422);
    expect((await t.post('/api/v1/promotions').send({ name: 'No price', type: 'TPR', productIds: [cola.id] })).status).toBe(422);
    expect((await t.post('/api/v1/promotions').send({ name: 'Bad mix', type: 'MIX_MATCH', productIds: [cola.id], buyQty: 1, priceCents: 100 })).status).toBe(422);
    expect((await t.post('/api/v1/promotions').send({ name: 'Other shop item', type: 'TPR', productIds: ['01900000-0000-7000-8000-000000000000'], priceCents: 1 })).status).toBe(404);
  });

  it('creates TPR, BOGO, mix & match and member prices; the till gets them in its offline snapshot', async () => {
    const mk = async (b) => { const r = await t.post('/api/v1/promotions').send(b); expect(r.status, JSON.stringify(r.body)).toBe(201); return r.body.data; };
    const tpr = await mk({ name: 'Cola sale', type: 'TPR', productIds: [cola.id], priceCents: 199 });
    expect(tpr).toMatchObject({ status: 'live', label: 'Sale 1.99' });
    await mk({ name: 'Soap BOGO', type: 'BOGO', productIds: [soap.id], buyQty: 1, getQty: 1, percentOff: 100 });
    await mk({ name: 'Snacks 3 for $5', type: 'MIX_MATCH', productIds: [cola.id, chips.id], buyQty: 3, priceCents: 500 });
    await mk({ name: 'Member milk', type: 'MEMBER', productIds: [milk.id], priceCents: 350 });
    await mk({ name: 'Next week', type: 'TPR', productIds: [milk.id], priceCents: 1, startsAt: new Date(Date.now() + 7 * 86400000).toISOString() });
    const snap = (await t.get('/sync/v1/snapshot')).body.data;
    expect(snap.promotions.map((p) => p.name).sort()).toEqual(['Cola sale', 'Member milk', 'Next week', 'Snacks 3 for $5', 'Soap BOGO']);
    const list = (await t.get('/api/v1/promotions?status=scheduled')).body.data;
    expect(list.map((p) => p.name)).toEqual(['Next week']);
  });

  it('prices a basket with every deal; the scheduled one does not apply yet', async () => {
    const r = await checkout([{ productId: cola.id, quantity: 2 }, { productId: chips.id, quantity: 2 }, { productId: soap.id, quantity: 2 }, { productId: milk.id, quantity: 1 }]);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const o = r.body.data.order;
    // cola on sale 1.99 × 2; then 3 for 5.00 on (1.99, 1.99, 1.99 chips) saves 0.97; one chips left; soap BOGO saves 5.00
    expect(o.subtotalCents).toBe(498 + 398 + 1000 + 400);
    expect(o.lineDiscountCents).toBe(100 + 97 + 500);
    expect(o.totalCents).toBe(2296 - 697);
    expect(o.promotions.map((p) => p.name).sort()).toEqual(['Cola sale', 'Snacks 3 for $5', 'Soap BOGO']);
    const soapLine = o.lines.find((l) => l.name === 'Soap');
    expect(soapLine.promoDiscountCents).toBe(500);
  });

  it('member price only when a customer is on the bill, and it follows the customer being added later', async () => {
    const r = await t.post('/api/v1/orders').send({ registerId: reg.id, lines: [{ productId: milk.id, quantity: 2 }] });
    expect(r.body.data.totalCents).toBe(800);
    const withCust = await t.patch(`/api/v1/orders/${r.body.data.id}`).send({ customerId: cust.id, version: r.body.data.version });
    expect(withCust.status, JSON.stringify(withCust.body)).toBe(200);
    expect(withCust.body.data.totalCents).toBe(700);
    expect(withCust.body.data.promotions[0]).toMatchObject({ name: 'Member milk', savingsCents: 100 });
  });

  it('switching a promotion off stops it at once', async () => {
    const list = (await t.get('/api/v1/promotions')).body.data;
    const bogo = list.find((p) => p.name === 'Soap BOGO');
    expect((await t.patch(`/api/v1/promotions/${bogo.id}`).send({ isActive: false })).body.data.status).toBe('off');
    const r = await checkout([{ productId: soap.id, quantity: 2 }]);
    expect(r.body.data.order.totalCents).toBe(1000);
  });

  it('coupons: percent and amount, minimum spend, use limit, expiry, case-insensitive code', async () => {
    const c1 = await t.post('/api/v1/promotions/coupons').send({ code: 'save10', name: '10% off', type: 'PERCENT', value: 10, minSpendCents: 1000 });
    expect(c1.status, JSON.stringify(c1.body)).toBe(201);
    expect(c1.body.data.code).toBe('SAVE10');
    expect((await t.post('/api/v1/promotions/coupons').send({ code: 'SAVE10', name: 'dup', type: 'FLAT', value: 100 })).status).toBe(422);
    await t.post('/api/v1/promotions/coupons').send({ code: 'ONCE2', name: '$2 off once', type: 'FLAT', value: 200, maxUses: 1 });
    await t.post('/api/v1/promotions/coupons').send({ code: 'OLD', name: 'Expired', type: 'FLAT', value: 200, endsAt: new Date(Date.now() - 1000).toISOString() });

    expect((await t.get('/api/v1/promotions/coupons/check?code=save10&subtotalCents=1200')).body.data).toMatchObject({ code: 'SAVE10', type: 'PERCENT', value: 10 });
    const low = await t.get('/api/v1/promotions/coupons/check?code=SAVE10&subtotalCents=500');
    expect(low.body.error.code).toBe('COUPON_MIN_SPEND');
    expect((await t.get('/api/v1/promotions/coupons/check?code=OLD')).body.error.code).toBe('COUPON_EXPIRED');
    expect((await t.get('/api/v1/promotions/coupons/check?code=NOPE')).body.error.code).toBe('COUPON_INVALID');

    const ok = await checkout([{ productId: soap.id, quantity: 3 }], { couponCode: 'save10', payments: [{ method: 'CASH', amountCents: 1350, tenderedCents: 1350 }] });
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(ok.body.data.order).toMatchObject({ couponCode: 'SAVE10', billDiscountCents: 150, totalCents: 1350, status: 'PAID' });
    expect(ok.body.data.order.promotions.find((p) => p.kind === 'coupon')).toMatchObject({ code: 'SAVE10', savingsCents: 150 });

    const under = await checkout([{ productId: chips.id, quantity: 1 }], { couponCode: 'SAVE10' });
    expect(under.status).toBe(422);
    expect(under.body.error.code).toBe('COUPON_MIN_SPEND');

    const first = await checkout([{ productId: milk.id, quantity: 1 }], { couponCode: 'ONCE2' });
    expect(first.body.data.order.totalCents).toBe(200);
    const second = await checkout([{ productId: milk.id, quantity: 1 }], { couponCode: 'ONCE2' });
    expect(second.body.error.code).toBe('COUPON_USED_UP');
  });

  it('a coupon on an open bill replaces the manual discount, and can be taken off', async () => {
    const o = (await t.post('/api/v1/orders').send({ registerId: reg.id, lines: [{ productId: soap.id, quantity: 4 }], billDiscount: { type: 'percent', value: 5 } })).body.data;
    expect(o.billDiscountCents).toBe(100);
    const on = await t.put(`/api/v1/orders/${o.id}/coupon`).send({ code: 'SAVE10' });
    expect(on.status, JSON.stringify(on.body)).toBe(200);
    expect(on.body.data).toMatchObject({ billDiscountCents: 200, couponCode: 'SAVE10', billDiscountType: null });
    const off = await t.put(`/api/v1/orders/${o.id}/coupon`).send({ code: null });
    expect(off.body.data).toMatchObject({ billDiscountCents: 0, couponCode: null });
    const list = (await t.get('/api/v1/promotions/coupons')).body.data;
    expect(list.find((c) => c.code === 'ONCE2').uses).toBe(1);
  });

  it('a cashier can look up a coupon but cannot create promotions', async () => {
    const roles = (await t.get('/api/v1/roles')).body.data;
    const cashierRole = roles.find((r) => r.key === 'CASHIER');
    const email = `cash${Date.now()}@test.abacco`;
    const u = await t.post('/api/v1/users').send({ name: 'Cass', email, password: 'Passw0rd!x', roleId: cashierRole.id, pin: '4321' });
    expect([200, 201]).toContain(u.status);
    const { login } = await import('../helpers/api.js');
    const c = await login(email, 'Passw0rd!x', t.businessId);
    expect((await c.get('/api/v1/promotions/coupons/check?code=SAVE10&subtotalCents=2000')).status).toBe(200);
    expect((await c.post('/api/v1/promotions').send({ name: 'Mine', type: 'TPR', productIds: [cola.id], priceCents: 1 })).status).toBe(403);
    expect((await c.get('/api/v1/promotions/current')).status).toBe(200);
  });
});
