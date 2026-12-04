import { describe, expect, it, beforeAll } from 'vitest';
import { api, registerTenant } from '../helpers/api.js';
import { mainDb } from '../../src/shared/db/mainClient.js';
import { withTenant } from '../../src/shared/db/transaction.js';

describe('tenant isolation', () => {
  let a; let b;
  beforeAll(async () => {
    a = await registerTenant('RESTAURANT');
    b = await registerTenant('SUPERMARKET');
  });

  it('rejects a business id the user has no access to (header tampering)', async () => {
    const r = await api().get('/api/v1/me/entitlements').set('Authorization', `Bearer ${a.token}`).set('X-Business-Id', b.businessId);
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('TENANT_DENIED');
  });

  it('requires a business header for tenant routes', async () => {
    const r = await api().get('/api/v1/me/entitlements').set('Authorization', `Bearer ${a.token}`);
    expect(r.body.error.code).toBe('TENANT_REQUIRED');
  });

  it('PostgreSQL RLS hides other tenants rows even without an application filter', async () => {
    const ctxA = { accountId: a.user.accountId, businessId: a.businessId };
    const rows = await withTenant(ctxA, (tx) => tx.taxRate.findMany({}));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.businessId === a.businessId)).toBe(true);
    const other = await withTenant(ctxA, (tx) => tx.taxRate.findMany({ where: { businessId: b.businessId } }));
    expect(other).toHaveLength(0);
  });

  it('PostgreSQL RLS rejects writes into another tenant', async () => {
    const ctxA = { accountId: a.user.accountId, businessId: a.businessId };
    await expect(withTenant(ctxA, (tx) => tx.taxRate.create({ data: { accountId: b.user.accountId, businessId: b.businessId, code: 'EVIL', name: 'x', rate: 1 } }))).rejects.toThrow();
  });

  it('without a tenant setting the app role sees no tenant rows at all', async () => {
    const rows = await mainDb.$transaction((tx) => tx.taxRate.findMany({ where: { businessId: a.businessId } }));
    expect(rows).toHaveLength(0);
  });

  it('platform tokens are not accepted by the customer API', async () => {
    const r = await api().get('/api/v1/me').set('Authorization', 'Bearer not-a-customer-token');
    expect(r.status).toBe(401);
  });
});
