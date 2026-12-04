import { z } from 'zod';

export const branchesQuery = z.object({ from: z.string().date().optional(), to: z.string().date().optional() });
export const copyCatalogBody = z.object({ targetBusinessId: z.string().uuid(), productIds: z.array(z.string().uuid()).max(2000).optional(), updatePrices: z.boolean().default(true) });
export const transferBody = z.object({
  targetBusinessId: z.string().uuid(), note: z.string().trim().max(200).optional(),
  lines: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().positive().max(1e6) })).min(1).max(200)
    .refine((l) => new Set(l.map((x) => x.productId)).size === l.length, 'Each item can appear once.'),
});
