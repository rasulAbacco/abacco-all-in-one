import { z } from 'zod';

export const poolRuleSchema = z.object({
  basis: z.enum(['hours', 'equal']),
  poolPercent: z.coerce.number().min(0, '0–100').max(100, '0–100'),
  positions: z.string().max(600).transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean)),
  note: z.string().max(300).optional(),
});
