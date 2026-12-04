import { z } from 'zod';

export const DIET_TAGS = ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'halal', 'kosher', 'spicy', 'contains-nuts'];
export const ALLERGENS = ['milk', 'eggs', 'fish', 'shellfish', 'tree nuts', 'peanuts', 'wheat', 'soy', 'sesame'];

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
export const menuFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  start: hhmm, end: hhmm,
  days: z.array(z.coerce.number().int().min(0).max(6)).min(1, 'Pick at least one day'),
  categoryIds: z.array(z.string().uuid()).min(1, 'Pick at least one category'),
  isActive: z.boolean().default(true),
}).refine((v) => v.start !== v.end, { path: ['end'], message: 'Start and end must differ' });

export const limitFormSchema = z.object({
  remaining: z.coerce.number().min(0).max(100000),
  dailyQty: z.union([z.literal(''), z.coerce.number().min(0).max(100000)]),
});

export const nutritionSchema = z.object({
  calories: z.union([z.literal(''), z.coerce.number().int().min(0).max(10000)]),
  dietTags: z.array(z.string()).default([]),
  allergens: z.array(z.string()).default([]),
});
