import { z } from 'zod';

const uuid = z.string().uuid();
export const recipeBody = z.object({
  variantId: uuid.nullable().optional(), yieldQty: z.number().positive().max(10000).default(1), instructions: z.string().max(5000).optional(),
  lines: z.array(z.object({ ingredientProductId: uuid, quantity: z.number().positive().max(100000), unit: z.string().max(12).default('each'), wastePercent: z.number().min(0).max(100).default(0) })).min(1).max(100),
});
export const productParams = z.object({ productId: uuid });
export const getQuery = z.object({ variantId: uuid.optional() });
export const prepListBody = z.object({ items: z.array(z.object({ productId: uuid, quantity: z.number().positive().max(100000) })).min(1).max(200) });
