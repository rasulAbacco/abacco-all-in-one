import { describe, expect, it, beforeAll } from 'vitest';
import { api, registerTenant } from '../helpers/api.js';

describe('back office: expenses, staff, reports, dashboard, devices, files, import/export', () => {
  let t; let reg;
  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET');
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set('Idempotency-Key', t.idem()).send({ registerId: reg.id, openingFloatCents: 5000 });
  });

  it('imports products from CSV (dry run reports errors, then imports)', async () => {
    const bad = 'name,price\n,1.00\nTea,abc\n';
    const dry = await t.post('/api/v1/import-export/products?dryRun=true').set('Content-Type', 'text/csv').send(bad);
    expect(dry.status, JSON.stringify(dry.body)).toBe(200);
    expect(dry.body.data.errors).toHaveLength(2);
    const good = 'name,sku,category,price,cost,stock,lowStockThreshold\nGreen Tea,TEA1,Drinks,4.50,2.00,10,2\n"Coffee, ground",COF1,Drinks,7.25,3.10,5,1\n';
    const r = await t.post('/api/v1/import-export/products').set('Content-Type', 'text/csv').send(good);
    expect(r.body.data.created).toBe(2);
    const again = await t.post('/api/v1/import-export/products').set('Content-Type', 'text/csv').send(good);
    expect(again.body.data.updated).toBe(2);
    const exp = await t.get('/api/v1/import-export/products.csv');
    expect(exp.headers['content-type']).toContain('text/csv');
    expect(exp.text).toContain('"Coffee, ground"');
  });

  it('sales feed the reports, P&L and dashboard', async () => {
    const products = (await t.get('/api/v1/catalog/products')).body.data;
    const tea = products.find((p) => p.sku === 'TEA1');
    const sale = await t.post('/api/v1/orders/checkout').set('Idempotency-Key', t.idem()).send({ registerId: reg.id, lines: [{ productId: tea.id, quantity: 2 }], payments: [{ method: 'CASH', amountCents: 900 }] });
    expect(sale.status, JSON.stringify(sale.body)).toBe(201);
    const rep = await t.get('/api/v1/reports/sales');
    expect(rep.status, JSON.stringify(rep.body)).toBe(200);
    expect(rep.body.data.totals.orders).toBe(1);
    expect(rep.body.data.totals.totalCents).toBe(900);
    expect(rep.body.data.byPayment[0].method).toBe('CASH');
    expect(rep.body.data.topProducts[0].name).toBe('Green Tea');
    const pl = await t.get('/api/v1/reports/profit-loss');
    expect(pl.status, JSON.stringify(pl.body)).toBe(200);
    expect(pl.body.data.revenueCents).toBe(900);
    expect(pl.body.data.cogsCents).toBe(400);
    const inv = await t.get('/api/v1/reports/inventory');
    expect(inv.body.data.totals.products).toBeGreaterThanOrEqual(2);
    const csv = await t.get('/api/v1/reports/products?format=csv');
    expect(csv.text.split('\r\n')[0]).toBe('name,quantity,netCents,costCents,profitCents,marginPercent');
    const tax = await t.get('/api/v1/reports/tax');
    expect(tax.status).toBe(200);
    const dash = await t.get('/api/v1/dashboard');
    expect(dash.status, JSON.stringify(dash.body)).toBe(200);
    expect(dash.body.data.today.totals.orders).toBe(1);
    expect(dash.body.data.openRegisters).toBe(1);
  });

  it('records a cash expense paid from the drawer and voids instead of deleting', async () => {
    const cats = (await t.get('/api/v1/expenses/categories')).body.data;
    const e = await t.post('/api/v1/expenses').set('Idempotency-Key', t.idem()).send({ categoryId: cats[0].id, description: 'Window cleaning', amountCents: 2000, spentOn: new Date().toISOString().slice(0, 10), payFromDrawer: true, registerId: reg.id });
    expect(e.status, JSON.stringify(e.body)).toBe(201);
    expect(e.body.data.status).toBe('approved');
    const cur = await t.get(`/api/v1/cash/sessions/current?registerId=${reg.id}`);
    expect(cur.body.data.summary.expectedCashCents).toBe(5000 + 900 - 2000);
    const pl = await t.get('/api/v1/reports/profit-loss');
    expect(pl.body.data.expensesCents).toBe(2000);
    const v = await t.post(`/api/v1/expenses/${e.body.data.id}/void`).send({ reason: 'duplicate' });
    expect(v.body.data.status).toBe('voided');
    expect((await t.delete(`/api/v1/expenses/${e.body.data.id}`)).status).toBe(404);
  });

  it('staff: profile, clock in/out with break, shift overlap, leave', async () => {
    const s = await t.post('/api/v1/staff').send({ name: 'Priya', hourlyRateCents: 1500 });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    const ci = await t.post('/api/v1/staff/time/clock-in').send({});
    expect(ci.status, JSON.stringify(ci.body)).toBe(201);
    expect((await t.post('/api/v1/staff/time/clock-in').send({})).status).toBe(409);
    await t.post('/api/v1/staff/time/break').send({});
    await t.post('/api/v1/staff/time/break').send({});
    const co = await t.post('/api/v1/staff/time/clock-out').send({ tipsDeclaredCents: 500 });
    expect(co.status, JSON.stringify(co.body)).toBe(200);
    const ts = await t.get('/api/v1/staff/timesheet');
    expect(ts.status, JSON.stringify(ts.body)).toBe(200);
    expect(ts.body.data.rows.length).toBeGreaterThanOrEqual(2);
    const base = new Date(Date.now() + 86400000);
    const sh = { staffId: s.body.data.id, startsAt: base.toISOString(), endsAt: new Date(base.getTime() + 4 * 3600000).toISOString() };
    expect((await t.post('/api/v1/staff/shifts').send(sh)).status).toBe(201);
    const overlap = await t.post('/api/v1/staff/shifts').send({ ...sh, startsAt: new Date(base.getTime() + 3600000).toISOString() });
    expect(overlap.body.error.code).toBe('SHIFT_OVERLAP');
    const lv = await t.post('/api/v1/staff/leave').send({ staffId: s.body.data.id, type: 'vacation', startsOn: '2027-01-10', endsOn: '2027-01-12' });
    expect(lv.status, JSON.stringify(lv.body)).toBe(201);
    const d = await t.post(`/api/v1/staff/leave/${lv.body.data.id}/decision`).send({ decision: 'approved' });
    expect(d.body.data.status).toBe('approved');
  });

  it('devices: pairing code is single use and the device token works for heartbeat', async () => {
    const d = await t.post('/api/v1/devices').send({ name: 'Front POS', kind: 'bridge' });
    expect(d.status, JSON.stringify(d.body)).toBe(201);
    const code = d.body.data.pairingCode;
    const pair = await api().post('/api/v1/device/pair').send({ code, appVersion: '1.0.0' });
    expect(pair.status, JSON.stringify(pair.body)).toBe(200);
    const again = await api().post('/api/v1/device/pair').send({ code });
    expect(again.body.error.code).toBe('PAIRING_INVALID');
    const hb = await api().post('/api/v1/device/heartbeat').set('Authorization', `Bearer ${pair.body.data.deviceToken}`).send({ appVersion: '1.0.0' });
    expect(hb.status).toBe(200);
    await t.patch(`/api/v1/devices/${d.body.data.id}`).send({ isActive: false });
    const revoked = await api().post('/api/v1/device/heartbeat').set('Authorization', `Bearer ${pair.body.data.deviceToken}`).send({});
    expect(revoked.status).toBe(401);
  });

  it('files: accepts a real PNG and rejects mismatched content', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a3cd4d5d0000000049454e44ae426082', 'hex');
    const up = await t.post('/api/v1/files?fileName=logo.png&entity=business').set('Content-Type', 'image/png').send(png);
    expect(up.status, JSON.stringify(up.body)).toBe(201);
    const get = await t.get(`/api/v1/files/${up.body.data.id}`);
    expect(get.status).toBe(200);
    expect(get.headers['content-type']).toBe('image/png');
    const fake = await t.post('/api/v1/files?fileName=x.png').set('Content-Type', 'image/png').send(Buffer.from('<script>alert(1)</script>'));
    expect(fake.status).toBe(422);
  });
});
