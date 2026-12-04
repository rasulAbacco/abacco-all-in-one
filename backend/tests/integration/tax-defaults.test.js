import { describe, expect, it } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });

/** Why "tax is not applied" on the POS, and the fixes: rate editing, default group, no GST wording. */
describe('Tax on POS bills (Supermarket and Restaurant)', () => {
  it('a new US business starts at 0%; once the rate is set, checkout adds tax (supermarket)', async () => {
    const t = await registerTenant('SUPERMARKET');
    const tax = (await t.get('/api/v1/tax')).body.data;
    expect(tax.groups.find((g) => g.isDefault).rates.map((r) => Number(r.rate))).toEqual([0]);
    const p = (await t.post('/api/v1/catalog/products').send({ name: 'Cereal', priceCents: 1000, openingStock: 5 })).body.data;
    const before = (await t.get('/api/v1/catalog/pos')).body.data.products.find((x) => x.id === p.id);
    expect(before.taxRates.every((r) => Number(r.rate) === 0)).toBe(true);
    const r = await t.patch(`/api/v1/tax/rates/${tax.rates[0].id}`).send({ rate: 8.25 });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const pos = (await t.get('/api/v1/catalog/pos')).body.data.products.find((x) => x.id === p.id);
    expect(pos.taxRates[0].rate).toBe(8.25);
    const reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 1000 });
    const sale = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: p.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 1083, tenderedCents: 1100 }] });
    expect(sale.status, JSON.stringify(sale.body)).toBe(201);
    expect(sale.body.data.order.taxCents).toBe(83);
    expect(sale.body.data.order.totalCents).toBe(1083);
  });

  it('"Make default" on another group moves untagged items to it (restaurant)', async () => {
    const t = await registerTenant('RESTAURANT');
    const rate = (await t.post('/api/v1/tax/rates').send({ name: 'City tax', code: 'CITY', rate: 10 })).body.data;
    const g = await t.post('/api/v1/tax/groups').send({ name: 'City', rateIds: [rate.id], isDefault: true });
    expect(g.status, JSON.stringify(g.body)).toBe(201);
    const p = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Burger', priceCents: 1000 })).body.data;
    const o = (await t.post('/api/v1/orders').send({ orderType: 'TAKEAWAY' })).body.data;
    const add = await t.post(`/api/v1/orders/${o.id}/lines`).send({ lines: [{ productId: p.id, quantity: 1 }] });
    expect(add.body.data.taxCents).toBe(100);
    expect(add.body.data.totalCents).toBe(1100);
  });

  it('a rupee business gets a plain 5% "Tax" (no GST wording) added on top, even on a US account', async () => {
    const r = await registerTenant('RESTAURANT', { country: 'US', currency: 'INR', timezone: 'Asia/Kolkata' });
    const tax = (await r.get('/api/v1/tax')).body.data;
    const def = tax.groups.find((g) => g.isDefault);
    expect(def.name).toBe('Tax');
    expect(def.rates.map((x) => [x.code, Number(x.rate)])).toEqual([['TAX', 5]]);
    expect(JSON.stringify(tax)).not.toMatch(/GST/);
    const dish = (await r.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Dosa', priceCents: 10000 })).body.data;
    const o = (await r.post('/api/v1/orders').send({ orderType: 'TAKEAWAY' })).body.data;
    const add = await r.post(`/api/v1/orders/${o.id}/lines`).send({ lines: [{ productId: dish.id, quantity: 1 }] });
    expect(add.body.data.taxCents).toBe(500);
    expect(add.body.data.totalCents).toBe(10500);
    const s = await registerTenant('SUPERMARKET', { country: 'IN', currency: 'INR', timezone: 'Asia/Kolkata' });
    expect((await s.get('/api/v1/me/entitlements')).body.data.settings.pricesIncludeTax).toBe(false);
  });

  it('changing the rate in Settings re-prices bills that are already open (restaurant table / takeaway)', async () => {
    const t = await registerTenant('RESTAURANT');
    const p = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Pasta', priceCents: 2000 })).body.data;
    const o = (await t.post('/api/v1/orders').send({ orderType: 'TAKEAWAY' })).body.data;
    const before = (await t.post(`/api/v1/orders/${o.id}/lines`).send({ sendToKitchen: true, lines: [{ productId: p.id, quantity: 1 }] })).body.data;
    expect(before.taxCents).toBe(0);
    const rate = (await t.get('/api/v1/tax')).body.data.rates[0];
    await t.patch(`/api/v1/tax/rates/${rate.id}`).send({ rate: 10 });
    const after = (await t.get(`/api/v1/orders/${o.id}`)).body.data;
    expect(after.taxCents).toBe(200);
    expect(after.totalCents).toBe(2200);
  });

  it('"Add rate" can join the default group; "release items" moves items off a group of their own', async () => {
    const t = await registerTenant('SUPERMARKET');
    const add = await t.post('/api/v1/tax/rates').send({ name: 'City', code: 'CITY', rate: 2, addToDefault: true });
    expect(add.status, JSON.stringify(add.body)).toBe(201);
    let tax = (await t.get('/api/v1/tax')).body.data;
    expect(tax.groups.find((g) => g.isDefault).rates.map((r) => r.code)).toContain('CITY');
    const zero = (await t.post('/api/v1/tax/groups').send({ name: 'Zero', rateIds: [] })).body.data;
    const p = (await t.post('/api/v1/catalog/products').send({ name: 'Soap', priceCents: 1000, taxGroupId: zero.id })).body.data;
    tax = (await t.get('/api/v1/tax')).body.data;
    expect(tax.groups.find((g) => g.id === zero.id).usage.products).toBe(1);
    expect((await t.get('/api/v1/catalog/pos')).body.data.products.find((x) => x.id === p.id).taxRates).toEqual([]);
    const rel = await t.post(`/api/v1/tax/groups/${zero.id}/release-items`).send({});
    expect(rel.body.data.products).toBe(1);
    expect((await t.get('/api/v1/catalog/pos')).body.data.products.find((x) => x.id === p.id).taxRates.map((r) => r.code)).toContain('CITY');
  });
});
