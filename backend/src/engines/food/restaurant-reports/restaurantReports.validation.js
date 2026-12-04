import { z } from 'zod';

export const rangeQuery = z.object({ from: z.string().date().optional(), to: z.string().date().optional() });
