import { z } from 'zod';

export const channelSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  commissionRate: z.coerce.number().min(0).max(100),
  isActive: z.boolean().default(true),
});
