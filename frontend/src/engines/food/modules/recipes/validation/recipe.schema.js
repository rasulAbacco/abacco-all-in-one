import { z } from 'zod';

export const recipeSchema = z.object({
  yieldQty: z.coerce.number().positive('Yield must be more than 0').max(10000),
  instructions: z.string().max(5000).optional(),
  lines: z.array(z.object({
    ingredientProductId: z.string().uuid('Pick an ingredient'),
    quantity: z.coerce.number().positive('Quantity must be more than 0').max(100000),
    unit: z.string().trim().max(12).default('each'),
    wastePercent: z.coerce.number().min(0).max(100).default(0),
  })).min(1, 'Add at least one ingredient').max(100)
    .refine((ls) => new Set(ls.map((l) => l.ingredientProductId)).size === ls.length, 'Each ingredient can appear once'),
});

export const prepSchema = z.object({ items: z.array(z.object({ productId: z.string().uuid(), quantity: z.coerce.number().positive().max(100000) })).min(1, 'Add at least one item') });
