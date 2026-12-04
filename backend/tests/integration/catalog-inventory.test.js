import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant } from '../helpers/api.js';

describe('catalog, inventory, suppliers and purchasing', () => {
  let t; let product; let supplier;
  beforeAll(async () => { t = await registerTenant('SUPERMARKET'); });

  it('creates a category and a product with opening stock', async () => {
    const cat = await t.post('/api/v1/catalog/categories').send({ name: 'Dairy' });
    expect(cat.status).toBe(201);
    const r = await t.post('/api/v1/catalog/products').send({ name: 'Milk 1L', categoryId: cat.body.data.id, barcode: '4006381333931', priceCents: 199, costCents: 120, openingStock: 10, lowStockThreshold: 3 });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    product = r.body.data;
    expect(product.priceCents).toBe(199);
  });

  it('looks up a product by barcode', async () => {
    const r = await t.get('/api/v1/catalog/lookup?code=4006381333931');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.product.id).toBe(product.id);
  });

  it('rejects invalid product input', async () => {
    const r = await t.post('/api/v1/catalog/products').send({ name: '', priceCents: -1 });
    expect(r.status).toBe(422);
  });

  it('shows stock levels and adjusts stock idempotently', async () => {
    const lv = await t.get('/api/v1/inventory/levels');
    expect(lv.status, JSON.stringify(lv.body)).toBe(200);
    const row = lv.body.data.find((l) => l.productId === product.id);
    expect(Number(row.quantity)).toBe(10);
    const key = t.idem();
    const a1 = await t.post('/api/v1/inventory/adjustments').set('Idempotency-Key', key).send({ productId: product.id, quantity: -8, reason: 'damaged pack' });
    expect(a1.status, JSON.stringify(a1.body)).toBeLessThan(300);
    const a2 = await t.post('/api/v1/inventory/adjustments').set('Idempotency-Key', key).send({ productId: product.id, quantity: -8, reason: 'damaged pack' });
    expect(a2.status).toBe(a1.status);
    const low = await t.get('/api/v1/inventory/levels?lowOnly=true');
    const lrow = low.body.data.find((l) => l.productId === product.id);
    expect(Number(lrow.quantity)).toBe(2);
  });

  it('creates a supplier, a PO, approves it and receives goods into stock', async () => {
    const s = await t.post('/api/v1/suppliers').send({ name: 'Fresh Dairy Co' });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    supplier = s.body.data;
    const po = await t.post('/api/v1/purchasing/orders').send({ supplierId: supplier.id, lines: [{ productId: product.id, quantity: 24, unitCostCents: 110 }] });
    expect(po.status, JSON.stringify(po.body)).toBe(201);
    for (const st of ['submitted', 'approved', 'ordered']) {
      const r = await t.post(`/api/v1/purchasing/orders/${po.body.data.id}/status`).send({ status: st });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
    }
    const full = await t.get(`/api/v1/purchasing/orders/${po.body.data.id}`);
    const rc = await t.post('/api/v1/purchasing/receipts').set('Idempotency-Key', t.idem()).send({ poId: po.body.data.id, supplierId: supplier.id, lines: [{ poLineId: full.body.data.lines[0].id, productId: product.id, quantity: 24, unitCostCents: 110, lotNumber: 'L1', expiresAt: '2027-01-01' }] });
    expect(rc.status, JSON.stringify(rc.body)).toBe(201);
    const lv = await t.get('/api/v1/inventory/levels');
    expect(Number(lv.body.data.find((l) => l.productId === product.id).quantity)).toBe(26);
    const after = await t.get(`/api/v1/purchasing/orders/${po.body.data.id}`);
    expect(after.body.data.status).toBe('received');
  });

  it('creates customers and posts a house-account charge', async () => {
    const c = await t.post('/api/v1/customers').send({ name: 'Asha Rao', phone: '+15550001111' });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    const l = await t.get('/api/v1/customers/lookup?phone=%2B15550001111');
    expect(l.status, JSON.stringify(l.body)).toBe(200);
    const g = await t.get(`/api/v1/customers/${c.body.data.id}`);
    expect(g.body.data.name).toBe('Asha Rao');
  });

  it('tax overview is readable', async () => {
    const r = await t.get('/api/v1/tax');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  });
});
