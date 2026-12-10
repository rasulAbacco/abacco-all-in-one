import { z } from 'zod';
import { CONTAINERS, HAPPY_HOUR_KINDS } from './bar.rules.js';

const uuid = z.string().uuid();
const cents = z.number().int().min(0).max(1e9);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour).');
const name = z.string().trim().min(1).max(60);
const sizeMl = z.number().int().min(10).max(200000);
const lineInput = z.object({ productId: uuid, variantId: uuid.optional(), modifierIds: z.array(uuid).max(20).default([]), quantity: z.number().positive().max(1000), notes: z.string().max(200).optional() });

export const idParam = z.object({ id: uuid });
export const range = z.object({ from: z.string().date().optional(), to: z.string().date().optional() });

export const openTabBody = z.object({
  name, customerId: uuid.optional(), cardLast4: z.string().regex(/^\d{4}$/).optional(), preauthCents: cents.optional(), limitCents: cents.optional(),
  tableId: uuid.optional(), lines: z.array(lineInput).max(100).optional(), sendToKitchen: z.boolean().optional(),
});
export const updateTabBody = z.object({ name: name.optional(), cardLast4: z.string().regex(/^\d{4}$/).nullable().optional(), limitCents: cents.optional() })
  .refine((b) => Object.keys(b).length > 0, 'Nothing to change.');

const happyBase = z.object({
  name: z.string().trim().min(1).max(60), days: z.array(z.number().int().min(0).max(6)).min(1).max(7), startTime: hhmm, endTime: hhmm,
  kind: z.enum(HAPPY_HOUR_KINDS), value: z.number().min(0).max(1e7), productIds: z.array(uuid).max(500).default([]), categoryIds: z.array(uuid).max(100).default([]), isActive: z.boolean().default(true),
});
export const happyHourBody = happyBase;
export const happyHourUpdate = happyBase.partial();

const pour = z.object({ name: z.string().trim().min(1).max(40), ml: z.number().int().min(5).max(200000), priceCents: cents });
export const poursBody = z.object({
  containerProductId: uuid, name: z.string().trim().min(1).max(160), categoryId: uuid.nullable().optional(), stationId: uuid.nullable().optional(),
  ageRestricted: z.number().int().min(0).max(25).nullable().optional(), pours: z.array(pour).min(1).max(8),
}).refine((b) => new Set(b.pours.map((p) => p.name.toLowerCase())).size === b.pours.length, 'Each pour needs its own name.');

export const containerBody = z.object({
  name: z.string().trim().min(1).max(160), container: z.enum(CONTAINERS), sizeMl, costPerContainerCents: cents.default(0), categoryId: uuid.nullable().optional(),
  openingContainers: z.number().min(0).max(10000).optional(), parContainers: z.number().min(0).max(10000).optional(), sku: z.string().max(60).optional(), barcode: z.string().max(40).optional(),
  pours: z.object({ name: z.string().trim().min(1).max(160).optional(), ageRestricted: z.number().int().min(0).max(25).nullable().optional(), stationId: uuid.nullable().optional(), sizes: z.array(pour).min(1).max(8) }).optional(),
});
export const setContainerBody = z.object({ container: z.enum(CONTAINERS), sizeMl });
export const receiveBody = z.object({ note: z.string().max(200).optional(), lines: z.array(z.object({ productId: uuid, containers: z.number().positive().max(10000), costPerContainerCents: cents.optional() })).min(1).max(200) });
export const tapBody = z.object({ productId: uuid, note: z.string().max(200).optional() });
export const emptyBody = z.object({ note: z.string().max(200).optional() });
export const countBody = z.object({
  note: z.string().max(200).optional(),
  lines: z.array(z.object({ productId: uuid, full: z.number().int().min(0).max(100000).default(0), partialMl: z.number().min(0).max(200000).optional(), partialTenths: z.number().min(0).max(10).optional() })).min(1).max(500),
});
