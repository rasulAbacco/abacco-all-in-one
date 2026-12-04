import { describe, expect, it } from 'vitest';
import { editUserSchema, generatePassword, newUserSchema, pinSchema, resetPasswordSchema, toUserBody } from './user.schema.js';

describe('user forms', () => {
  it('validates a new user', () => {
    const ok = newUserSchema.safeParse({ name: 'Ann Lee', email: 'ANN@x.com ', roleId: 'r1', password: 'Secret!23', pin: '' });
    expect(ok.success).toBe(true);
    expect(ok.data.email).toBe('ann@x.com');
    expect(newUserSchema.safeParse({ name: 'A', email: 'bad', roleId: '', password: 'short', pin: '12' }).error.issues.map((i) => i.path[0]).sort())
      .toEqual(['email', 'name', 'password', 'pin', 'roleId']);
  });

  it('requires matching passwords and PINs', () => {
    expect(resetPasswordSchema.safeParse({ password: 'Secret!23', confirm: 'Secret!24' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: 'Secret!23', confirm: 'Secret!23' }).success).toBe(true);
    expect(pinSchema.safeParse({ pin: '1234', confirm: '1234' }).success).toBe(true);
    expect(pinSchema.safeParse({ pin: '12a4', confirm: '12a4' }).success).toBe(false);
  });

  it('edit body carries only changes; blank phone clears it', () => {
    const original = { name: 'Ann Lee', email: 'ann@x.com', phone: '123', role: { id: 'r1' } };
    const v = editUserSchema.parse({ name: 'Ann Lee', email: 'ann@x.com', phone: '', roleId: 'r2' });
    expect(toUserBody(v, original)).toEqual({ phone: null, roleId: 'r2' });
  });

  it('new user body leaves out blank optional fields', () => {
    const v = newUserSchema.parse({ name: 'Bo Ri', email: 'bo@x.com', roleId: 'r1', password: 'Secret!23', pin: '' });
    expect(toUserBody(v)).toEqual({ name: 'Bo Ri', email: 'bo@x.com', roleId: 'r1', password: 'Secret!23', mustChangePassword: true });
  });

  it('generates strong temporary passwords', () => {
    const p = generatePassword();
    expect(p).toHaveLength(12);
    expect(p).toMatch(/[A-Z]/); expect(p).toMatch(/[a-z]/); expect(p).toMatch(/\d/); expect(p).toMatch(/[!@#$%*?]/);
  });
});
