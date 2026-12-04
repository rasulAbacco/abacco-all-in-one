import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { client, registerTenant } from '../helpers/api.js';

const idem = () => ({ 'Idempotency-Key': randomUUID() });

describe('Multi-branch', () => {
  let main; let second; let other; let rice; let soap; let tea;
  beforeAll(async () => {
    main = await registerTenant('SUPERMARKET');
    const made = await main.post('/api/v1/businesses').send({ type: 'SUPERMARKET', name: 'Uptown branch' });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    second = client({ ...main, businessId: made.body.data.id });
    other = await registerTenant('SUPERMARKET');
    const cat = (await main.post('/api/v1/catalog/categories').send({ name: 'Pantry' })).body.data;
    rice = (await main.post('/api/v1/catalog/products').send({ name: 'Rice 5kg', sku: 'RICE5', barcode: '0001112223334', categoryId: cat.id, priceCents: 1200, costCents: 800, trackStock: true, openingStock: 20 })).body.data;
    soap = (await main.post('/api/v1/catalog/products').send({ name: 'Bar soap', sku: 'SOAP1', priceCents: 300, costCents: 100, trackStock: true, openingStock: 5 })).body.data;
    tea = (await main.post('/api/v1/catalog/products').send({ name: 'Green tea', sku: 'T100', priceCents: 400, trackStock: true, openingStock: 9 })).body.data;
    await second.post('/api/v1/catalog/products').send({ name: 'Claw hammer', sku: 't100', priceCents: 1500, trackStock: true });
    await second.post('/api/v1/catalog/products').send({ name: 'rice  5KG', sku: 'rice5', priceCents: 1100, costCents: 750, trackStock: true });
  });

  it('copies items and prices to another store, matched by SKU, creating missing categories', async () => {
    const r = await main.post('/api/v1/branches/copy-catalog').set(idem()).send({ targetBusinessId: second.businessId });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data).toMatchObject({ created: 1, updated: 1, skipped: 1 });
    expect(r.body.data.clashes[0]).toMatchObject({ name: 'Green tea', code: 'T100', there: 'Claw hammer' });
    const list = (await second.get('/api/v1/catalog/products?limit=50')).body.data;
    expect(list.find((p) => p.sku.toLowerCase() === 'rice5')).toMatchObject({ priceCents: 1200, name: 'rice  5KG' });
    const copied = list.find((p) => p.sku === 'SOAP1');
    expect(copied).toMatchObject({ priceCents: 300 });
    expect(Number(copied.stockQuantity ?? copied.stock ?? 0)).toBe(0);
    expect((await second.get('/api/v1/catalog/categories')).body.data.map((c) => c.name)).toContain('Pantry');
  });

  it('moves stock out of this store and into the other in one go', async () => {
    const r = await main.post('/api/v1/branches/transfers').set(idem()).send({ targetBusinessId: second.businessId, note: 'weekend', lines: [{ productId: rice.id, quantity: 4 }] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const here = (await main.get('/api/v1/inventory/levels')).body.data.find((x) => x.productId === rice.id || x.id === rice.id);
    const there = (await second.get('/api/v1/inventory/levels')).body.data.find((x) => (x.sku || '').toLowerCase() === 'rice5');
    expect(Number(here.quantity)).toBe(16);
    expect(Number(there.quantity)).toBe(4);
  });

  it('is all or nothing: not enough stock leaves both stores unchanged', async () => {
    const r = await main.post('/api/v1/branches/transfers').set(idem()).send({ targetBusinessId: second.businessId, lines: [{ productId: rice.id, quantity: 1 }, { productId: soap.id, quantity: 50 }] });
    expect(r.status).toBeGreaterThanOrEqual(400);
    const here = (await main.get('/api/v1/inventory/levels')).body.data.find((x) => x.productId === rice.id || x.id === rice.id);
    const there = (await second.get('/api/v1/inventory/levels')).body.data.find((x) => (x.sku || '').toLowerCase() === 'rice5');
    expect(Number(here.quantity)).toBe(16);
    expect(Number(there.quantity)).toBe(4);
  });

  it('refuses to move stock into a different item that happens to share the code', async () => {
    const r = await main.post('/api/v1/branches/transfers').set(idem()).send({ targetBusinessId: second.businessId, lines: [{ productId: tea.id, quantity: 1 }] });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('ITEM_CODE_CLASH');
  });

  it('shows every store side by side and refuses stores of another account', async () => {
    const o = await main.get('/api/v1/branches');
    expect(o.status, JSON.stringify(o.body)).toBe(200);
    expect(o.body.data.map((b) => b.name)).toContain('Uptown branch');
    expect(o.body.data.find((b) => b.current).id).toBe(main.businessId);
    const x = await main.post('/api/v1/branches/transfers').set(idem()).send({ targetBusinessId: other.businessId, lines: [{ productId: rice.id, quantity: 1 }] });
    expect(x.status).toBe(404);
  });
});
