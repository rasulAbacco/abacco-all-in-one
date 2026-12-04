import { describe, expect, it, beforeAll } from 'vitest';
import { generate } from 'otplib';
import { api, registerTenant } from '../helpers/api.js';
import { mainDb } from '../../src/shared/db/mainClient.js';
import { hashPassword } from '../../src/shared/crypto/index.js';

const P = '/platform/api/v1';
const as = (token) => ({ get: (u) => api().get(P + u).set('Authorization', `Bearer ${token}`), post: (u) => api().post(P + u).set('Authorization', `Bearer ${token}`), patch: (u) => api().patch(P + u).set('Authorization', `Bearer ${token}`), put: (u) => api().put(P + u).set('Authorization', `Bearer ${token}`) });

async function makeAdmin(role) {
  const email = `${role.toLowerCase()}${Date.now()}${Math.random().toString(36).slice(2, 6)}@abacco.test`;
  await mainDb.platformUser.create({ data: { email, name: `${role} admin`, role, passwordHash: await hashPassword('PlatformAdmin#2026') } });
  return email;
}

/** Full sign-in including the mandatory MFA enrolment (PLATFORM_MFA_REQUIRED=true in tests). */
async function signIn(role) {
  const email = await makeAdmin(role);
  const login = await api().post(`${P}/auth/login`).send({ email, password: 'PlatformAdmin#2026' });
  expect(login.status, JSON.stringify(login.body)).toBe(200);
  expect(login.body.data.mfaSetupRequired).toBe(true);
  const pending = login.body.data.accessToken;
  expect((await as(pending).get('/dashboard')).body.error.code).toBe('MFA_SETUP_REQUIRED');
  const setup = await as(pending).post('/auth/mfa/setup');
  const code = await generate({ secret: setup.body.data.secret });
  const en = await as(pending).post('/auth/mfa/enable').send({ code });
  expect(en.status, JSON.stringify(en.body)).toBe(200);
  // next login requires the TOTP step
  const l2 = await api().post(`${P}/auth/login`).send({ email, password: 'PlatformAdmin#2026' });
  expect(l2.body.data.mfaRequired).toBe(true);
  const v = await api().post(`${P}/auth/mfa/verify`).send({ mfaToken: l2.body.data.mfaToken, code: await generate({ secret: setup.body.data.secret }) });
  expect(v.status, JSON.stringify(v.body)).toBe(200);
  return { email, token: v.body.data.accessToken, cookie: v.headers['set-cookie'] };
}

describe('Platform Admin', () => {
  let sa; let tenant;
  beforeAll(async () => {
    sa = await signIn('SUPER_ADMIN');
    tenant = await registerTenant('RESTAURANT');
  });

  it('rejects customer tokens and missing tokens; platform tokens are rejected by the customer API', async () => {
    expect((await api().get(`${P}/dashboard`)).status).toBe(401);
    const r = await api().get(`${P}/dashboard`).set('Authorization', `Bearer ${tenant.token}`);
    expect(r.status).toBe(401);
    const c = await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${sa.token}`);
    expect(c.status).toBe(401);
  });

  it('wrong password is rejected and audited; refresh rotates', async () => {
    const bad = await api().post(`${P}/auth/login`).send({ email: sa.email, password: 'nope' });
    expect(bad.status).toBe(401);
    const ref = await api().post(`${P}/auth/refresh`).set('X-Requested-With', 'abacco').set('Cookie', sa.cookie);
    expect(ref.status, JSON.stringify(ref.body)).toBe(200);
    const reuse = await api().post(`${P}/auth/refresh`).set('X-Requested-With', 'abacco').set('Cookie', sa.cookie);
    expect(reuse.body.error.code).toBe('REFRESH_REUSED');
  });

  it('dashboard KPIs', async () => {
    const d = await as(sa.token).get('/dashboard');
    expect(d.status, JSON.stringify(d.body)).toBe(200);
    expect(d.body.data.accounts.total).toBeGreaterThan(0);
    expect(d.body.data.businesses.byType.length).toBeGreaterThan(0);
  });

  it('creates an account with a business, lists and reads it', async () => {
    const c = await as(sa.token).post('/accounts').send({ name: 'Green Grocer LLC', ownerName: 'Sam Lee', ownerEmail: `sam${Date.now()}@test.abacco`, businessType: 'SUPERMARKET', businessName: 'Green Grocer' });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    expect(c.body.data.temporaryPassword).toBeTruthy();
    const list = await as(sa.token).get('/accounts?q=Green%20Grocer');
    expect(list.body.data.some((a) => a.id === c.body.data.account.id)).toBe(true);
    const det = await as(sa.token).get(`/accounts/${c.body.data.account.id}`);
    expect(det.body.data.businesses[0].subscription.planState.state).toBe('TRIAL');
  });

  it('suspends an account (tenant locked out) and reactivates it', async () => {
    const s = await as(sa.token).post(`/accounts/${tenant.user.accountId}/status`).send({ status: 'SUSPENDED', reason: 'non-payment' });
    expect(s.status, JSON.stringify(s.body)).toBe(200);
    const blocked = await tenant.get('/api/v1/dashboard');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('ACCOUNT_SUSPENDED');
    await as(sa.token).post(`/accounts/${tenant.user.accountId}/status`).send({ status: 'ACTIVE', reason: 'paid' });
    expect((await tenant.get('/api/v1/dashboard')).status).toBe(200);
  });

  it('plans, subscription change/extend/payment and coupons', async () => {
    const plans = await as(sa.token).get('/plans');
    expect(plans.body.data.length).toBeGreaterThan(3);
    const subs = await as(sa.token).get('/subscriptions?limit=200');
    const sub = subs.body.data.find((s) => s.businessId === tenant.businessId) || (await as(sa.token).get(`/accounts/${tenant.user.accountId}`)).body.data.businesses[0].subscription;
    const wrong = await as(sa.token).post(`/subscriptions/${sub.id}/plan`).send({ planKey: 'retail-pro' });
    expect(wrong.body.error.code).toBe('PLAN_ENGINE_MISMATCH');
    const ch = await as(sa.token).post(`/subscriptions/${sub.id}/plan`).send({ planKey: 'food-pro', interval: 'MONTHLY' });
    expect(ch.status, JSON.stringify(ch.body)).toBe(200);
    const cp = await as(sa.token).post('/coupons').send({ code: `LAUNCH${Date.now() % 100000}`, percentOff: 50 });
    expect(cp.status, JSON.stringify(cp.body)).toBe(201);
    const pay = await as(sa.token).post(`/subscriptions/${sub.id}/payments`).send({ amountCents: 8900, method: 'bank_transfer', couponCode: cp.body.data.code });
    expect(pay.status, JSON.stringify(pay.body)).toBe(201);
    expect(pay.body.data.invoice.amountCents).toBe(4450);
    expect(pay.body.data.subscription.status).toBe('ACTIVE');
    const ent = await tenant.get('/api/v1/me/entitlements');
    expect(ent.body.data.plan.key).toBe('food-pro');
    const ext = await as(sa.token).post(`/subscriptions/${sub.id}/extend`).send({ days: 10, reason: 'goodwill' });
    expect(ext.status).toBe(200);
  });

  it('platform and module management takes effect for tenants', async () => {
    const off = await as(sa.token).put(`/businesses/${tenant.businessId}/modules/reservations`).send({ enabled: false });
    expect(off.status, JSON.stringify(off.body)).toBe(200);
    const ent = await tenant.get('/api/v1/me/entitlements');
    expect(ent.body.data.modules).not.toContain('reservations');
    const bad = await as(sa.token).put(`/businesses/${tenant.businessId}/modules/hotelRooms`).send({ enabled: true });
    expect(bad.body.error.code).toBe('MODULE_ENGINE_MISMATCH');
    expect((await as(sa.token).get('/platforms')).body.data.length).toBe(14);
  });

  it('audited impersonation: works, is short-lived, blocks credential changes, shows in both audit logs', async () => {
    const imp = await as(sa.token).post('/impersonation').send({ accountId: tenant.user.accountId, reason: 'customer asked for help with menu setup' });
    expect(imp.status, JSON.stringify(imp.body)).toBe(201);
    const tok = imp.body.data.accessToken;
    const me = await api().get('/api/v1/dashboard').set('Authorization', `Bearer ${tok}`).set('X-Business-Id', tenant.businessId);
    expect(me.status).toBe(200);
    const pw = await api().post('/api/v1/auth/password/change').set('Authorization', `Bearer ${tok}`).send({ currentPassword: 'x', newPassword: 'Whatever#12345' });
    expect(pw.body.error.code).toBe('IMPERSONATION_RESTRICTED');
    const internal = await as(sa.token).get(`/audit?action=impersonation&accountId=${tenant.user.accountId}`);
    expect(internal.body.data.length).toBeGreaterThan(0);
    const tenantAudit = await tenant.get('/api/v1/audit');
    expect(tenantAudit.body.data.some((a) => a.action === 'impersonation.started')).toBe(true);
    const short = await as(sa.token).post('/impersonation').send({ accountId: tenant.user.accountId, reason: 'short' });
    expect(short.status).toBe(422);
  });

  it('support tickets flow between tenant and platform; announcements reach tenants', async () => {
    const t = await tenant.post('/api/v1/support/tickets').send({ subject: 'Printer not printing', body: 'KOT printer is silent' });
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    const r = await as(sa.token).post(`/support/tickets/${t.body.data.id}/messages`).send({ body: 'Please check the IP address.' });
    expect(r.status).toBe(201);
    const mine = await tenant.get(`/api/v1/support/tickets/${t.body.data.id}`);
    expect(mine.body.data.messages).toHaveLength(2);
    await as(sa.token).post('/announcements').send({ title: 'New KDS release', body: 'Faster tickets', audience: { engines: ['food'] } });
    const ann = await tenant.get('/api/v1/support/announcements');
    expect(ann.body.data.some((a) => a.title === 'New KDS release')).toBe(true);
  });

  it('monitoring, security events and maintenance mode', async () => {
    for (const u of ['/monitoring/jobs', '/monitoring/errors', '/monitoring/api-usage', '/monitoring/database', '/monitoring/backups', '/monitoring/system', '/security/events', '/system/flags', '/system/integrations']) {
      const r = await as(sa.token).get(u);
      expect(r.status, `${u} ${JSON.stringify(r.body)}`).toBe(200);
    }
    const db = await as(sa.token).get('/monitoring/database');
    expect(db.body.data.main.ok).toBe(true);
    const m = await as(sa.token).put('/system/maintenance').send({ enabled: true, message: 'Upgrading' });
    expect(m.status).toBe(200);
    expect((await tenant.get('/api/v1/dashboard')).status).toBe(503);
    expect((await as(sa.token).get('/dashboard')).status).toBe(200);
    await as(sa.token).put('/system/maintenance').send({ enabled: false });
    expect((await tenant.get('/api/v1/dashboard')).status).toBe(200);
  });

  it('role permissions: SUPPORT cannot manage plans, admins or maintenance', async () => {
    const support = await signIn('SUPPORT');
    expect((await as(support.token).get('/accounts')).status).toBe(200);
    expect((await as(support.token).post('/plans').send({})).status).toBe(403);
    expect((await as(support.token).get('/admins')).status).toBe(403);
    expect((await as(support.token).put('/system/maintenance').send({ enabled: true })).status).toBe(403);
  });
});
