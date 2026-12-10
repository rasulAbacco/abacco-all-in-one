import { z } from 'zod';
import { MAX_COMBO_PICKS, PRODUCE_UNITS, WASTE_KIND_KEYS } from './juice.rules.js';

const uuid = z.string().uuid();
const cents = z.number().int().min(0).max(1e9);
const qty = z.number().positive().max(100000);
const date = z.string().date();

export const idParam = z.object({ id: uuid });
export const range = z.object({ from: date.optional(), to: date.optional() });

export const produceBody = z.object({
  name: z.string().trim().min(1).max(80), unit: z.enum(PRODUCE_UNITS).default('kg'), costPerUnitCents: cents.default(0),
  shelfLifeDays: z.number().int().min(1).max(60).default(5), parQty: z.number().min(0).max(100000).optional(), reorderQty: z.number().min(0).max(100000).optional(),
  categoryId: uuid.nullable().optional(), openingQty: qty.optional(),
});
export const setProduceBody = z.object({ shelfLifeDays: z.number().int().min(1).max(60), parQty: z.number().min(0).max(100000).optional(), reorderQty: z.number().min(0).max(100000).optional() });

export const receiveBody = z.object({
  supplierName: z.string().trim().max(80).optional(), note: z.string().trim().max(200).optional(),
  lines: z.array(z.object({ productId: uuid, quantity: qty, unitCostCents: cents.optional(), useBy: date.optional() })).min(1).max(100),
});

export const wasteBody = z.object({ productId: uuid, quantity: qty, kind: z.enum(WASTE_KIND_KEYS), reason: z.string().trim().max(200).optional(), batchId: uuid.optional() });
export const writeOffBody = z.object({ productIds: z.array(uuid).max(500).optional() });

const slot = z.object({
  label: z.string().trim().min(1).max(40), count: z.number().int().min(1).max(MAX_COMBO_PICKS).default(1), optional: z.boolean().default(false),
  options: z.array(z.object({ productId: uuid, variantId: uuid.nullable().optional(), upchargeCents: cents.max(100000).default(0) })).min(1).max(40),
});
export const comboBody = z.object({
  name: z.string().trim().min(1).max(80), description: z.string().max(300).nullable().optional(), priceCents: cents.min(1),
  categoryId: uuid.nullable().optional(), stationId: uuid.nullable().optional(), slots: z.array(slot).min(1).max(6),
});
export const comboUpdateBody = comboBody.partial().extend({ isActive: z.boolean().optional() })
  .refine((b) => Object.keys(b).length > 0, 'Nothing to change.');
