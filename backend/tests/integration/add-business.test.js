import { describe, expect, it, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { registerTenant, login, client } from '../helpers/api.js';
import { BUSINESS_TYPE_KEYS } from '../../src/shared/config/businessTypes.js';

/** Owner self-serve "Add business": catalogue, create on trial, idempotency, switch, and the no-Stripe fallback. */
describe('Add business (no Stripe keys: trial fallback)', () => {
  let owner; let admin;
  beforeAll(async () => {
    owner = await registerTenant('RESTAURANT');
    const roles = (await owner.get('/api/v1/roles')).body.data;
    const email = `admin${Date.now()}@test.abacco`;
    const u = await owner.post('/api/v1/users').send({ name: 'Ad Min', email, password: 'Admin!234xyz', roleId: roles.find((r) => r.key === 'ADMIN').id, mustChangePassword: false });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    admin = await login(email, 'Admin!234xyz', owner.businessId);
  });

  it('catalogue lists all 15 platforms with plans from config, and reports payments off', async () => {
    const r = await owner.get('/api/v1/businesses/catalog');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const { platforms, payments, canAdd, trialDays } = r.body.data;
    expect(canAdd).toBe(true);
    expect(trialDays).toBeGreaterThan(0);
    expect(payments).toEqual({ stripe: false, mode: null });
    expect(platforms.map((p) => p.key).sort()).toEqual([...BUSINESS_TYPE_KEYS].sort());
    const supermarket = platforms.find((p) => p.key === 'SUPERMARKET');
    expect(supermarket.plans.map((p) => p.key)).toEqual(expect.arrayContaining(['retail-starter', 'retail-pro']));
    expect(supermarket.plans.some((p) => p.key.startsWith('food-'))).toBe(false);
    expect(platforms.find((p) => p.key === 'HOSPITAL').plans.some((p) => p.key === 'hospital')).toBe(false); // custom-quote plan is not self-serve
    expect(typeof supermarket.plans[0].monthlyPriceCents).toBe('number');
  });

  it('only the owner may add a business', async () => {
    const r = await admin.post('/api/v1/businesses').send({ type: 'SUPERMARKET', name: 'Admin Mart' });
    expect(r.status).toBe(403);
    expect((await admin.get('/api/v1/businesses/catalog')).body.data.canAdd).toBe(false);
  });

  it('rejects a plan that does not fit the platform', async () => {
    const r = await owner.post('/api/v1/businesses').send({ type: 'SUPERMARKET', name: 'Wrong Plan Mart', planKey: 'food-pro' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('PLAN_NOT_AVAILABLE');
  });

  it('creates the business on the free trial, idempotently, and the owner can switch to it without signing in again', async () => {
    const key = randomUUID();
    const body = { type: 'SUPERMARKET', name: `Corner Mart ${Date.now()}`, planKey: 'retail-pro', interval: 'MONTHLY', sampleData: false };
    const created = await owner.post('/api/v1/businesses').set('Idempotency-Key', key).send(body);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const biz = created.body.data;
    expect(biz).toMatchObject({ type: 'SUPERMARKET', engine: 'retail', name: body.name });

    const again = await owner.post('/api/v1/businesses').set('Idempotency-Key', key).send(body);
    expect(again.status).toBe(201);
    expect(again.headers['idempotent-replay']).toBe('true');
    expect(again.body.data.id).toBe(biz.id);
    const misuse = await owner.post('/api/v1/businesses').set('Idempotency-Key', key).send({ ...body, name: 'Other' });
    expect(misuse.status).toBe(409);

    const mine = (await owner.get('/api/v1/businesses')).body.data;
    expect(mine.filter((b) => b.id === biz.id)).toHaveLength(1);
    expect(mine.length).toBe(2);

    // Same access token, new X-Business-Id: no re-login needed.
    const switched = client({ ...owner, businessId: biz.id });
    const ent = await switched.get('/api/v1/me/entitlements');
    expect(ent.status, JSON.stringify(ent.body)).toBe(200);
    expect(ent.body.data).toMatchObject({ businessId: biz.id, businessType: 'SUPERMARKET', engine: 'retail' });
    expect(ent.body.data.plan).toMatchObject({ key: 'trial', state: 'TRIAL' });
    expect(ent.body.data.role.key).toBe('OWNER');

    // The new tenant is isolated from the first one.
    const products = await switched.get('/api/v1/catalog/products');
    expect(products.status).toBe(200);
    // Only the US grocery deposit / bag-fee items it was provisioned with; nothing from the first tenant.
    expect(products.body.data.filter((p) => !p.attributes?.role)).toEqual([]);
    expect(products.body.data.map((p) => p.sku).sort()).toEqual(['BAGFEE', 'DEP05', 'DEP10']);
  });

  it('a new business starts with the platform sample menu unless the owner unticks it', async () => {
    const created = await owner.post('/api/v1/businesses').set('Idempotency-Key', randomUUID()).send({ type: 'COFFEE_SHOP', name: `Bean Bar ${Date.now()}` });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const cafe = client({ ...owner, businessId: created.body.data.id });
    const pos = await cafe.get('/api/v1/catalog/pos');
    expect(pos.status, JSON.stringify(pos.body)).toBe(200);
    expect(pos.body.data.products.filter((p) => p.attributes?.seed === 'coffee-shop').length).toBeGreaterThanOrEqual(50);
    const info = await cafe.get('/api/v1/catalog/sample-data');
    expect(info.body.data).toMatchObject({ available: true, platform: 'Coffee shop' });
    expect(info.body.data.loaded).toBe(info.body.data.items);
  });

  it('upgrade options list the right plans, and checkout says payments are not set up', async () => {
    const opts = await owner.get('/api/v1/subscription/options');
    expect(opts.status, JSON.stringify(opts.body)).toBe(200);
    expect(opts.body.data.current).toMatchObject({ planKey: 'trial', isTrial: true, stripeLinked: false });
    expect(opts.body.data.plans.map((p) => p.key)).toEqual(expect.arrayContaining(['food-starter', 'food-pro', 'food-premium']));
    expect(opts.body.data.payments.stripe).toBe(false);
    const r = await owner.post('/api/v1/subscription/checkout').set('Idempotency-Key', randomUUID()).send({ planKey: 'food-pro' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('PAYMENTS_NOT_CONFIGURED');
  });
});
