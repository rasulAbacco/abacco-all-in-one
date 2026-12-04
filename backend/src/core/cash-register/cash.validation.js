import { z } from 'zod';

const cents = z.number().int().min(0).max(1e10);
export const registerBody = z.object({ name: z.string().trim().min(1).max(60), code: z.string().max(12).nullable().optional(), deviceId: z.string().uuid().nullable().optional(), isActive: z.boolean().default(true) });
export const openBody = z.object({ registerId: z.string().uuid(), openingFloatCents: cents, note: z.string().max(300).optional() });
export const movementBody = z.object({ type: z.enum(['cash_in', 'cash_out', 'drop', 'payout', 'no_sale']), amountCents: cents.default(0), reason: z.string().trim().min(2).max(200) });
export const closeBody = z.object({ countedCashCents: cents, denominations: z.record(z.string().regex(/^\d+$/), z.number().int().min(0)).optional(), note: z.string().max(300).optional() });
export const sessionsQuery = z.object({ registerId: z.string().uuid().optional(), status: z.enum(['open', 'closed']).optional() });
export const currentQuery = z.object({ registerId: z.string().uuid().optional() });
