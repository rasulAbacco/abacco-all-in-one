import { describe, expect, it } from 'vitest';
import { registerTenant } from '../helpers/api.js';

describe('Idempotency: a rejected payment does not lock its key', () => {
  it('card for more than due is refused, then the corrected tender with the same key goes through (and replays)', async () => {
    const t = await registerTenant('RESTAURANT');
    const reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set({ 'Idempotency-Key': t.idem() }).send({ registerId: reg.id, openingFloatCents: 1000 });
    const p = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Thali', priceCents: 64900 })).body.data;
    const o = (await t.post('/api/v1/orders').send({ orderType: 'TAKEAWAY', lines: [{ productId: p.id, quantity: 1 }] })).body.data;
    const key = { 'Idempotency-Key': `pay-${o.id}-retry-test` };
    const bad = await t.post(`/api/v1/orders/${o.id}/payments`).set(key).send({ payments: [{ method: 'CARD', amountCents: o.totalCents + 5000, reference: 'R' }] });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.status).toBeLessThan(500);
    const good = await t.post(`/api/v1/orders/${o.id}/payments`).set(key).send({ payments: [{ method: 'CARD', amountCents: o.totalCents, reference: 'R' }] });
    expect(good.status, JSON.stringify(good.body)).toBe(200);
    expect(good.body.data.order.status).toBe('PAID');
    const again = await t.post(`/api/v1/orders/${o.id}/payments`).set(key).send({ payments: [{ method: 'CARD', amountCents: o.totalCents, reference: 'R' }] });
    expect(again.headers['idempotent-replay']).toBe('true');
    const other = await t.post(`/api/v1/orders/${o.id}/payments`).set(key).send({ payments: [{ method: 'CASH', amountCents: o.totalCents }] });
    expect(other.body.error.code).toBe('IDEMPOTENCY_MISMATCH');
  });
});
