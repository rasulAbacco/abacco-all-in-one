import { z } from 'zod';

export const WASTE_REASONS = ['Spoiled', 'Expired', 'Dropped / spilled', 'Overproduction', 'Returned by guest', 'Burnt / remade', 'Staff meal'];
export const wasteSchema = z.object({
  productId: z.string().uuid('Pick an item'),
  quantity: z.coerce.number().positive('Quantity must be more than 0').max(100000),
  reason: z.string().trim().min(2, 'Give a reason').max(200),
});
