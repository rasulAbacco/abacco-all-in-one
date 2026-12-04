import { z } from 'zod';
import { PERMISSION_KEYS } from '../../shared/config/permissions.js';

const permissionKey = z.string().refine((k) => k === '*' || PERMISSION_KEYS.includes(k) || (k.endsWith('.*') && PERMISSION_KEYS.some((p) => p.startsWith(k.slice(0, -1)))), 'Unknown permission');
export const roleBody = z.object({
  key: z.string().regex(/^[A-Z][A-Z0-9_]{1,39}$/, 'Use UPPER_SNAKE_CASE.'), name: z.string().trim().min(2).max(60),
  level: z.number().int().min(1).max(85), permissions: z.array(permissionKey).max(200), limits: z.object({ maxDiscountPercent: z.number().min(0).max(100).optional() }).default({}),
});
export const roleUpdateBody = roleBody.omit({ key: true }).partial();
export const overrideRequestBody = z.object({ permission: z.string().refine((k) => PERMISSION_KEYS.includes(k), 'Unknown permission'), reason: z.string().trim().min(2).max(200), context: z.record(z.any()).default({}) });
export const overrideApproveBody = z.object({ approverUserId: z.string().uuid(), pin: z.string().regex(/^\d{4,8}$/) });
