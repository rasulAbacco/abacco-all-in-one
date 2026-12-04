import { z } from 'zod';

export const taxRateBody = z.object({ name: z.string().trim().min(1).max(60), code: z.string().trim().regex(/^[A-Z0-9_]{1,20}$/), rate: z.number().min(0).max(100), jurisdiction: z.string().max(80).optional(), isActive: z.boolean().default(true) });
export const taxRateCreate = taxRateBody.extend({ addToDefault: z.boolean().default(false) });
export const taxRateUpdate = taxRateBody.partial();
export const taxGroupBody = z.object({ name: z.string().trim().min(1).max(60), rateIds: z.array(z.string().uuid()).max(10), isDefault: z.boolean().default(false) });
export const taxGroupUpdate = taxGroupBody.partial();
