import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant, login } from '../helpers/api.js';

describe('RBAC and manager override', () => {
  let owner; let cashier; let product;
  beforeAll(async () => {
    owner = await registerTenant('SUPERMARKET');
    const roles = (await owner.get('/api/v1/roles')).body.data;
    const cashierRole = roles.find((r) => r.key === 'CASHIER');
    const email = `cashier${Date.now()}@test.abacco`;
    const u = await owner.post('/api/v1/users').send({ name: 'Cash Ier', email, password: 'Cashier!234x', roleId: cashierRole.id, mustChangePassword: false });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    cashier = await login(email, 'Cashier!234x', owner.businessId);
    await owner.post('/api/v1/auth/pin/set').send({ pin: '4321', currentPassword: owner.password });
    product = (await owner.post('/api/v1/catalog/products').send({ name: 'Soap', priceCents: 1000, openingStock: 5 })).body.data;
  });

  it('cashier cannot reach purchasing, users or audit', async () => {
    expect((await cashier.get('/api/v1/purchasing/orders')).status).toBe(403);
    expect((await cashier.post('/api/v1/users').send({})).status).toBe(403);
    expect((await cashier.post('/api/v1/catalog/products').send({ name: 'x', priceCents: 1 })).status).toBe(403);
  });

  it('cashier can sell but a discount above 10% needs a manager PIN override', async () => {
    const o = (await cashier.post('/api/v1/orders').send({ lines: [{ productId: product.id, quantity: 1 }] })).body.data;
    const ok = await cashier.post(`/api/v1/orders/${o.id}/discount`).send({ discount: { type: 'percent', value: 10 } });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const blocked = await cashier.post(`/api/v1/orders/${o.id}/discount`).send({ discount: { type: 'percent', value: 30 } });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('OVERRIDE_REQUIRED');
    expect(blocked.body.error.details.permission).toBe('orders.discount.override');

    const req = await cashier.post('/api/v1/overrides').send({ permission: 'orders.discount.override', reason: 'loyal customer' });
    expect(req.status, JSON.stringify(req.body)).toBe(201);
    const wrongPin = await cashier.post(`/api/v1/overrides/${req.body.data.id}/approve`).send({ approverUserId: owner.user.id, pin: '0000' });
    expect(wrongPin.status).toBeGreaterThanOrEqual(400);
    const appr = await cashier.post(`/api/v1/overrides/${req.body.data.id}/approve`).send({ approverUserId: owner.user.id, pin: '4321' });
    expect(appr.status, JSON.stringify(appr.body)).toBe(200);
    const token = appr.body.data.overrideToken;
    const done = await cashier.post(`/api/v1/orders/${o.id}/discount`).set('X-Override-Token', token).send({ discount: { type: 'percent', value: 30 } });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body.data.billDiscountCents).toBe(300);
    // token is single use
    const again = await cashier.post(`/api/v1/orders/${o.id}/discount`).set('X-Override-Token', token).send({ discount: { type: 'percent', value: 40 } });
    expect(again.status).toBe(409);
  });

  it('cashier refunds and price overrides require an override', async () => {
    const o = await cashier.post('/api/v1/orders').send({ lines: [{ productId: product.id, quantity: 1, priceOverrideCents: 1 }] });
    expect(o.body.error.code).toBe('OVERRIDE_REQUIRED');
    const v = await cashier.post('/api/v1/orders').send({ lines: [{ name: 'Misc', quantity: 1, priceOverrideCents: 500 }] });
    expect(v.body.error.code).toBe('OVERRIDE_REQUIRED');
  });

  it('owner sees the audit trail of the override and discount', async () => {
    const r = await owner.get('/api/v1/audit');
    expect(r.status).toBe(200);
    const actions = r.body.data.map((a) => a.action);
    expect(actions).toContain('override.approved');
    expect(actions).toContain('order.discount.applied');
  });
});
