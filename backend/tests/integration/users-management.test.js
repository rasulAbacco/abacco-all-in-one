import { describe, expect, it, beforeAll } from 'vitest';
import { api, registerTenant, login } from '../helpers/api.js';

/** Users & roles screen actions: edit, enable/disable sign-in, reset password, PIN, unlock, sign out everywhere. */
describe('users management', () => {
  let owner; let roles; let staff; let email;
  const PASS = 'Staff!234x';
  beforeAll(async () => {
    owner = await registerTenant('RESTAURANT');
    roles = (await owner.get('/api/v1/roles')).body.data;
    email = `staff${Date.now()}@test.abacco`;
    const res = await owner.post('/api/v1/users').send({ name: 'Wait Er', email, password: PASS, roleId: roles.find((r) => r.key === 'CASHIER').id, pin: '1234', mustChangePassword: false });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    staff = res.body.data;
  });

  it('lists users without secrets and with status flags', async () => {
    const list = (await owner.get('/api/v1/users')).body.data;
    const row = list.find((u) => u.id === staff.id);
    expect(row).toMatchObject({ hasPin: true, accessActive: true, canSignIn: true, locked: false, mustChangePassword: false });
    expect(row.passwordHash).toBeUndefined();
    expect(list.find((u) => u.isOwner)).toBeTruthy();
  });

  it('edits name, email, phone and role', async () => {
    const manager = roles.find((r) => r.key === 'MANAGER');
    email = `renamed${Date.now()}@test.abacco`;
    const res = await owner.patch(`/api/v1/users/${staff.id}`).send({ name: 'Waiter One', email, phone: '+91 99999 00000', roleId: manager.id });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Waiter One', email, phone: '+91 99999 00000', role: { key: 'MANAGER' } });
    const dup = await owner.patch(`/api/v1/users/${staff.id}`).send({ email: owner.email });
    expect(dup.status).toBe(409);
  });

  it('removes and sets the POS PIN', async () => {
    expect((await owner.patch(`/api/v1/users/${staff.id}`).send({ pin: null })).body.data.hasPin).toBe(false);
    expect((await owner.patch(`/api/v1/users/${staff.id}`).send({ pin: '5678' })).body.data.hasPin).toBe(true);
    expect((await owner.patch(`/api/v1/users/${staff.id}`).send({ pin: '12' })).status).toBe(422);
  });

  it('disabling sign-in blocks login and ends sessions; enabling restores it', async () => {
    const session = await login(email, PASS, owner.businessId);
    expect((await session.get('/api/v1/auth/me')).status).toBe(200);
    const off = await owner.post(`/api/v1/users/${staff.id}/status`).send({ isActive: false });
    expect(off.status, JSON.stringify(off.body)).toBe(200);
    expect(off.body.data).toMatchObject({ accessActive: false, canSignIn: false });
    expect((await session.get('/api/v1/auth/me')).status).toBe(401);
    expect((await api().post('/api/v1/auth/login').send({ email, password: PASS })).status).toBe(401);

    const on = await owner.post(`/api/v1/users/${staff.id}/status`).send({ isActive: true });
    expect(on.body.data).toMatchObject({ accessActive: true, canSignIn: true });
    expect((await api().post('/api/v1/auth/login').send({ email, password: PASS })).status).toBe(200);
  });

  it('resets the password, unlocks and signs out everywhere', async () => {
    const session = await login(email, PASS, owner.businessId);
    const reset = await owner.post(`/api/v1/users/${staff.id}/reset-password`).send({ password: 'NewPass!987', mustChangePassword: true });
    expect(reset.status, JSON.stringify(reset.body)).toBe(200);
    expect(reset.body.data.mustChangePassword).toBe(true);
    expect((await session.get('/api/v1/auth/me')).status).toBe(401);
    expect((await api().post('/api/v1/auth/login').send({ email, password: PASS })).status).toBe(401);
    const fresh = await login(email, 'NewPass!987', owner.businessId);

    expect((await owner.post(`/api/v1/users/${staff.id}/unlock`)).status).toBe(200);
    expect((await owner.post(`/api/v1/users/${staff.id}/sign-out`)).status).toBe(200);
    expect((await fresh.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('protects the owner and the signed-in user', async () => {
    const ownerId = owner.user.id;
    for (const [method, path, body] of [['patch', '', { name: 'Hacked' }], ['post', '/status', { isActive: false }], ['post', '/reset-password', { password: 'Whatever!123' }], ['post', '/unlock'], ['post', '/sign-out']]) {
      const res = await owner[method](`/api/v1/users/${ownerId}${path}`).send(body || {});
      expect(res.status, path).toBe(403);
    }
  });

  it('a user from another tenant cannot be managed', async () => {
    const other = await registerTenant('SUPERMARKET');
    expect((await other.post(`/api/v1/users/${staff.id}/status`).send({ isActive: false })).status).toBe(404);
    expect((await other.patch(`/api/v1/users/${staff.id}`).send({ name: 'X Y' })).status).toBe(404);
  });
});
