import { z } from 'zod';

export const password = z.string().min(8, 'Use at least 8 characters.').max(128);
export const loginBody = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(128) });
export const mfaVerifyBody = z.object({ mfaToken: z.string().min(10), code: z.string().trim().min(6).max(20) });
export const mfaCodeBody = z.object({ code: z.string().trim().min(6).max(10) });
export const mfaDisableBody = z.object({ password: z.string().min(1), code: z.string().trim().min(6).max(20) });
export const forgotBody = z.object({ email: z.string().trim().toLowerCase().email() });
export const resetBody = z.object({ token: z.string().min(20), password });
export const changePasswordBody = z.object({ currentPassword: z.string().min(1), newPassword: password });
export const pinBody = z.object({ userId: z.string().uuid(), pin: z.string().regex(/^\d{4,8}$/, 'PIN is 4–8 digits.') });
export const setPinBody = z.object({ pin: z.string().regex(/^\d{4,8}$/, 'PIN is 4–8 digits.'), currentPassword: z.string().min(1) });
