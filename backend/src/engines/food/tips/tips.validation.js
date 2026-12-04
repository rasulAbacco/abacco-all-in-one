import { z } from 'zod';

const range = { from: z.string().date(), to: z.string().date() };
export const summaryQuery = z.object(range);
export const poolQuery = z.object({
  ...range, basis: z.enum(['hours', 'equal']).optional(), poolPercent: z.coerce.number().min(0).max(100).optional(),
  positions: z.string().max(600).optional().transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined)),
});
export const distributeBody = z.object({ ...range, basis: z.enum(['hours', 'equal']).optional(), poolPercent: z.number().min(0).max(100).optional(), positions: z.array(z.string().trim().min(1).max(40)).max(30).optional(), note: z.string().max(300).optional() });
