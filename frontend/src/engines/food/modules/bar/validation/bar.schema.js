import { z } from 'zod';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, e.g. 16:00');
const money = z.coerce.number().min(0, 'Cannot be negative').max(1e7);

/** Happy hour form: value is a % for PERCENT, a price in currency units for AMOUNT_OFF / FIXED (sent in cents). */
export const happyHourSchema = z.object({
  name: z.string().trim().min(1, 'Give it a name').max(60),
  days: z.array(z.coerce.number().int().min(0).max(6)).min(1, 'Pick at least one day'),
  startTime: hhmm, endTime: hhmm,
  kind: z.enum(['PERCENT', 'AMOUNT_OFF', 'FIXED']),
  value: money,
  categoryIds: z.array(z.string()).default([]), productIds: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
}).refine((v) => v.kind !== 'PERCENT' || v.value <= 100, { path: ['value'], message: 'At most 100%' })
  .refine((v) => v.categoryIds.length + v.productIds.length > 0, { path: ['categoryIds'], message: 'Pick drinks or categories' });

export const toHappyHourBody = (v) => ({ ...v, value: v.kind === 'PERCENT' ? v.value : Math.round(v.value * 100) });

const pour = z.object({ name: z.string().trim().min(1, 'Name').max(40), ml: z.coerce.number().int().min(5, 'At least 5 ml'), price: money });
/** New bottle / keg with the drinks poured from it. Sizes in ml, money in currency units (sent in cents). */
export const containerSchema = z.object({
  name: z.string().trim().min(1, 'Give it a name').max(160),
  container: z.enum(['bottle', 'keg', 'can', 'box']),
  sizeMl: z.coerce.number().int().min(10, 'At least 10 ml').max(200000),
  cost: money, openingContainers: z.coerce.number().min(0).max(10000).default(0), parContainers: z.coerce.number().min(0).max(10000).default(0),
  drinkName: z.string().trim().max(160).optional(), categoryId: z.string().optional(), ageRestricted: z.coerce.number().int().min(0).max(25).optional(),
  pours: z.array(pour).max(8),
}).refine((v) => v.pours.every((p) => p.ml <= v.sizeMl), { path: ['pours'], message: 'A pour cannot be bigger than the container' });

export const toContainerBody = (v) => ({
  name: v.name, container: v.container, sizeMl: v.sizeMl, categoryId: v.categoryId || null, costPerContainerCents: Math.round(v.cost * 100), openingContainers: v.openingContainers || undefined, parContainers: v.parContainers || undefined,
  ...(v.pours.length ? { pours: { name: v.drinkName || undefined, ageRestricted: v.ageRestricted || null, sizes: v.pours.map((p) => ({ name: p.name, ml: p.ml, priceCents: Math.round(p.price * 100) })) } } : {}),
});
