import { z } from 'zod';

export const noteBody = z.object({ kind: z.enum(['note', 'feedback', 'complaint', 'reminder', 'communication']).default('note'), body: z.string().trim().min(1).max(2000), rating: z.number().int().min(1).max(5).optional(), dueAt: z.string().datetime().optional(), status: z.string().max(20).optional() });
export const noteUpdate = z.object({ status: z.string().max(20) });
export const ledgerBody = z.object({ ledger: z.enum(['loyalty', 'house', 'stamps']), type: z.enum(['adjust', 'payment', 'charge', 'earn', 'redeem']), amount: z.number().int().min(-1e10).max(1e10), note: z.string().trim().min(2).max(200), method: z.string().max(20).optional() });
