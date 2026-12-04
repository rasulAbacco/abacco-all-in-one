import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = () => ({ 'Idempotency-Key': randomUUID() });

describe('Integration Hub', () => {
  let t;
  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET');
    const p = (await t.post('/api/v1/catalog/products').send({ name: 'Tea', priceCents: 500 })).body.data;
    await t.post('/api/v1/orders/checkout').set(idem()).send({ lines: [{ productId: p.id, quantity: 2 }], payments: [{ method: 'CARD', amountCents: 1000 }] });
  });

  it('lists what is connected without exposing any secret', async () => {
    const r = await t.get('/api/v1/integrations');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.map((x) => x.key)).toEqual(expect.arrayContaining(['card', 'storage', 'email', 'sms', 'marketplaces', 'devices', 'accounting']));
    const text = JSON.stringify(r.body);
    for (const k of [process.env.R2_SECRET_ACCESS_KEY, process.env.SMTP_PASS, process.env.STRIPE_SECRET_KEY, process.env.JWT_SECRET, 'whsec_'].filter(Boolean)) expect(text).not.toContain(k);
  });

  it('exports a daily sales journal CSV for the accountant', async () => {
    const r = await t.get('/api/v1/integrations/accounting-export');
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    const [head, row] = r.text.split('\r\n');
    expect(head).toBe('date,bills,gross_sales,discounts,net_sales,tax,service_charge,tips,total_collected,refunds,tender_card,expenses');
    expect(row).toMatch(/^\d{4}-\d{2}-\d{2},1,10\.00,0\.00,10\.00,[\d.]+,0\.00,0\.00,[\d.]+,0\.00,[\d.]+,0\.00$/);
  });
});
