import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = () => ({ 'Idempotency-Key': randomUUID() });

describe('Advanced analytics', () => {
  let t; let a; let b;
  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET');
    const reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem()).send({ registerId: reg.id, openingFloatCents: 10000 });
    a = (await t.post('/api/v1/catalog/products').send({ name: 'Coffee beans', priceCents: 1000, costCents: 600, trackStock: true, openingStock: 50 })).body.data;
    b = (await t.post('/api/v1/catalog/products').send({ name: 'Mints', priceCents: 100, costCents: 90, trackStock: true, openingStock: 50 })).body.data;
    await t.post('/api/v1/catalog/products').send({ name: 'Fondue set', priceCents: 4000, costCents: 2500, trackStock: true, openingStock: 3 });
    for (let i = 0; i < 3; i += 1) await t.post('/api/v1/orders/checkout').set(idem()).send({ lines: [{ productId: a.id, quantity: 2 }, { productId: b.id, quantity: 1 }], payments: [{ method: 'CARD', amountCents: 2100 }] });
  });

  it('compares with the previous period, ranks items A/B/C, shows margins, slow movers and busy hours', async () => {
    const r = await t.get('/api/v1/reports/advanced');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const d = r.body.data;
    expect(d.compare.current).toMatchObject({ bills: 3, netCents: 6300 });
    expect(d.compare.previous.bills).toBe(0);
    expect(d.abc.items[0]).toMatchObject({ name: 'Coffee beans', class: 'A', revenueCents: 6000, costCents: 3600 });
    expect(d.abc.items[1]).toMatchObject({ name: 'Mints', class: 'C' });
    expect(d.lowMargin[0].name).toBe('Mints');
    expect(d.slowMovers.items.map((x) => x.name)).toContain('Fondue set');
    expect(d.slowMovers.items.map((x) => x.name)).not.toContain('Coffee beans');
    expect(d.heatmap.reduce((s, h) => s + h.bills, 0)).toBe(3);
  });

  it('is refused when the plan or business does not have the module', async () => {
    await t.put('/api/v1/business/modules/advancedReports').send({ enabled: false });
    const r = await t.get('/api/v1/reports/advanced');
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('MODULE_DISABLED');
  });
});
