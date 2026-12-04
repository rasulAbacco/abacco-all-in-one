import { describe, expect, it } from 'vitest';
import { generate } from 'otplib';
import { api, login, registerTenant } from '../helpers/api.js';

describe('auth', () => {
  it('registers an account with a trial business and signs in', async () => {
    const t = await registerTenant('SUPERMARKET');
    expect(t.businesses).toHaveLength(1);
    expect(t.businesses[0].type).toBe('SUPERMARKET');
    const me = await t.get('/api/v1/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(t.email);
    const ent = await t.get('/api/v1/me/entitlements');
    expect(ent.body.data.plan.state).toBe('TRIAL');
    expect(ent.body.data.modules).toContain('barcode');
    expect(ent.body.data.modules).not.toContain('kds');
  });

  it('rejects wrong passwords with a generic message and locks after 5 failures', async () => {
    const t = await registerTenant();
    for (let i = 0; i < 5; i += 1) {
      const r = await api().post('/api/v1/auth/login').send({ email: t.email, password: 'wrong-password' });
      expect(r.status).toBe(401);
      expect(r.body.error.code).toBe('INVALID_CREDENTIALS');
    }
    const locked = await api().post('/api/v1/auth/login').send({ email: t.email, password: t.password });
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it('rejects duplicate signup emails', async () => {
    const t = await registerTenant();
    const r = await api().post('/api/v1/auth/register').send({ accountName: 'Dup Account', name: 'Y Z', email: t.email, password: 'Passw0rd!x', businessType: 'RESTAURANT', businessName: 'Dup', acceptTerms: true });
    expect(r.status).toBe(409);
  });

  it('requires BAA acceptance for healthcare signups', async () => {
    const r = await api().post('/api/v1/auth/register').send({ accountName: 'Clinic', name: 'Doc Tor', email: `doc${Date.now()}@t.abacco`, password: 'Passw0rd!x', businessType: 'DENTAL_CLINIC', businessName: 'Smile', acceptTerms: true });
    expect(r.status).toBe(422);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const t = await registerTenant();
    const first = await api().post('/api/v1/auth/refresh').set('Cookie', t.cookie).set('X-Requested-With', 'abacco');
    expect(first.status).toBe(200);
    const second = await api().post('/api/v1/auth/refresh').set('Cookie', first.headers['set-cookie']).set('X-Requested-With', 'abacco');
    expect(second.status).toBe(200);
    // Replaying the first (already rotated) cookie = theft → family revoked
    const replay = await api().post('/api/v1/auth/refresh').set('Cookie', t.cookie).set('X-Requested-With', 'abacco');
    expect(replay.body.error.code).toBe('REFRESH_REUSED');
    const afterRevoke = await api().post('/api/v1/auth/refresh').set('Cookie', second.headers['set-cookie']).set('X-Requested-With', 'abacco');
    expect(afterRevoke.status).toBe(401);
  });

  it('refresh requires the CSRF header', async () => {
    const t = await registerTenant();
    const r = await api().post('/api/v1/auth/refresh').set('Cookie', t.cookie);
    expect(r.status).toBe(403);
  });

  it('logout-all invalidates existing access tokens', async () => {
    const t = await registerTenant();
    expect((await t.post('/api/v1/auth/logout-all')).status).toBe(200);
    const r = await t.get('/api/v1/me');
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('TOKEN_REVOKED');
  });

  it('supports TOTP MFA setup, login challenge and backup codes', async () => {
    const t = await registerTenant();
    const setup = await t.post('/api/v1/auth/mfa/setup');
    expect(setup.body.data.qr).toMatch(/^data:image\/png/);
    const code = await generate({ secret: setup.body.data.secret });
    const enable = await t.post('/api/v1/auth/mfa/enable').send({ code });
    expect(enable.status).toBe(200);
    expect(enable.body.data.backupCodes).toHaveLength(8);
    const step1 = await api().post('/api/v1/auth/login').send({ email: t.email, password: t.password });
    expect(step1.body.data.mfaRequired).toBe(true);
    const bad = await api().post('/api/v1/auth/mfa/verify').send({ mfaToken: step1.body.data.mfaToken, code: '000000' });
    expect(bad.status).toBe(401);
    const ok = await api().post('/api/v1/auth/mfa/verify').send({ mfaToken: step1.body.data.mfaToken, code: enable.body.data.backupCodes[0] });
    expect(ok.status).toBe(200);
    expect(ok.body.data.accessToken).toBeTruthy();
    const reuse = await api().post('/api/v1/auth/mfa/verify').send({ mfaToken: step1.body.data.mfaToken, code: enable.body.data.backupCodes[0] });
    expect(reuse.status).toBe(401);
  });

  it('resets a password with a single-use token', async () => {
    const t = await registerTenant();
    const f = await api().post('/api/v1/auth/password/forgot').send({ email: t.email });
    const token = f.body.data.testToken;
    expect(token).toBeTruthy();
    expect((await api().post('/api/v1/auth/password/reset').send({ token, password: 'NewPassw0rd!' })).status).toBe(200);
    expect((await api().post('/api/v1/auth/password/reset').send({ token, password: 'Another1!x' })).status).toBe(422);
    await expect(login(t.email, 'NewPassw0rd!')).resolves.toBeTruthy();
  });

  it('switches staff by PIN only inside the device business', async () => {
    const t = await registerTenant();
    const roles = await t.get('/api/v1/roles');
    const cashier = roles.body.data.find((r) => r.key === 'CASHIER');
    const u = await t.post('/api/v1/users').send({ name: 'Cash Ier', email: `c${Date.now()}@t.abacco`, password: 'Passw0rd!x', roleId: cashier.id, pin: '4321' });
    expect(u.status).toBe(201);
    const bad = await t.post('/api/v1/auth/pin').send({ userId: u.body.data.id, pin: '0000' });
    expect(bad.status).toBe(401);
    const ok = await t.post('/api/v1/auth/pin').send({ userId: u.body.data.id, pin: '4321' });
    expect(ok.status).toBe(200);
    const asCashier = await api().get('/api/v1/me/entitlements').set('Authorization', `Bearer ${ok.body.data.accessToken}`).set('X-Business-Id', t.businessId);
    expect(asCashier.body.data.role.key).toBe('CASHIER');
  });
});
