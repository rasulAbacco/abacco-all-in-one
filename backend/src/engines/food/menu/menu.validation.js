import { z } from 'zod';

const uuid = z.string().uuid();
const minute = z.number().int().min(0).max(1440);
export const menuBody = z.object({
  name: z.string().trim().min(1).max(60), startMinute: minute, endMinute: minute,
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([0, 1, 2, 3, 4, 5, 6]),
  categoryIds: z.array(uuid).min(1).max(200), sortOrder: z.number().int().default(0), isActive: z.boolean().default(true),
}).refine((m) => m.startMinute !== m.endMinute, { message: 'Start and end time must differ', path: ['endMinute'] });
export const menuUpdate = z.object({
  name: z.string().trim().min(1).max(60).optional(), startMinute: minute.optional(), endMinute: minute.optional(),
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(), categoryIds: z.array(uuid).min(1).max(200).optional(),
  sortOrder: z.number().int().optional(), isActive: z.boolean().optional(),
});
export const limitBody = z.object({ remaining: z.number().min(0).max(100000), dailyQty: z.number().min(0).max(100000).nullable().optional() });
export const availabilityQuery = z.object({ at: z.string().datetime().optional() });
