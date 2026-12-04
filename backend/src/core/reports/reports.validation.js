import { z } from 'zod';

export const rangeQuery = z.object({
  from: z.string().date().optional(), to: z.string().date().optional(), format: z.enum(['json', 'csv']).default('json'),
  groupBy: z.enum(['day', 'hour', 'week', 'month']).default('day'), limit: z.coerce.number().int().min(1).max(500).default(20),
});
