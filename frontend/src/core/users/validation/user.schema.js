import { z } from 'zod';

const name = z.string().trim().min(2, 'Enter at least 2 characters').max(120);
const email = z.string().trim().toLowerCase().email('Enter a valid email');
const phone = z.string().trim().max(30).regex(/^[+\d\s()-]*$/, 'Use digits, spaces, + ( ) or -').optional().default('');
const password = z.string().min(8, 'Use at least 8 characters').max(128);
const optionalPin = z.union([z.literal(''), z.string().regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits')]).optional().default('');

/** Edit an existing user: profile and role. */
export const editUserSchema = z.object({ name, email, phone, roleId: z.string().min(1, 'Pick a role') });

/** New user: profile, role, temporary password and optional POS PIN. */
export const newUserSchema = editUserSchema.extend({ password, mustChangePassword: z.boolean().default(true), pin: optionalPin });

export const resetPasswordSchema = z.object({ password, confirm: z.string(), mustChangePassword: z.boolean().default(true) })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export const pinSchema = z.object({ pin: z.string().regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits'), confirm: z.string() })
  .refine((v) => v.pin === v.confirm, { path: ['confirm'], message: 'PINs do not match' });

/** User record → edit form values. */
export const toUserForm = (u) => ({ name: u?.name ?? '', email: u?.email ?? '', phone: u?.phone ?? '', roleId: u?.role?.id ?? '', password: '', mustChangePassword: true, pin: '' });

/** Form values → API body. Edit sends only what changed; blank phone clears it; blank PIN is left out. */
export function toUserBody(v, original) {
  const body = { name: v.name.trim(), email: v.email.trim().toLowerCase(), phone: v.phone?.trim() ? v.phone.trim() : null, roleId: v.roleId };
  if (!original) {
    const create = { ...body, password: v.password, mustChangePassword: v.mustChangePassword };
    if (create.phone === null) delete create.phone;
    if (v.pin) create.pin = v.pin;
    return create;
  }
  return Object.fromEntries(Object.entries(body).filter(([k, val]) => (k === 'roleId' ? val !== original.role?.id : val !== (original[k] ?? null))));
}

/** A readable temporary password (no look-alike characters), always with a letter, digit and symbol. */
export function generatePassword(len = 12) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%*?'];
  const all = sets.join('');
  const rnd = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const chars = sets.map((s) => s[rnd(s.length)]);
  while (chars.length < len) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}
