import { z } from 'zod';
import { password } from '../auth/auth.validation.js';

const pin = z.string().regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits.');

export const createUserBody = z.object({
  name: z.string().trim().min(2).max(120), email: z.string().trim().toLowerCase().email(), phone: z.string().max(30).optional(),
  username: z.string().trim().min(3).max(40).optional(), password, roleId: z.string().uuid(),
  pin: pin.optional(), mustChangePassword: z.boolean().default(true),
});
/** Profile, role and POS PIN. `pin: null` removes the PIN. `isActive` is still accepted for older clients (same rules as /status). */
export const updateUserBody = z.object({
  name: z.string().trim().min(2).max(120), email: z.string().trim().toLowerCase().email(), phone: z.string().trim().max(30).nullable(),
  roleId: z.string().uuid(), isActive: z.boolean(), pin: pin.nullable(),
}).partial();
export const userStatusBody = z.object({ isActive: z.boolean() });
export const resetUserPasswordBody = z.object({ password, mustChangePassword: z.boolean().default(true) });
export const grantAccessBody = z.object({ businessId: z.string().uuid(), roleKey: z.string().min(2).max(40) });
