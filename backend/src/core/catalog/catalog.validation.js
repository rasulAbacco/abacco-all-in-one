import { z } from 'zod';

/** Picture address: an https/http URL (e.g. the R2 public bucket) or Abacco's own media route. No other schemes. */
const imageUrl = z.string().trim().max(500).refine((v) => /^https?:\/\/[^\s"'<>]+$/i.test(v) || /^\/api\/v1\/media\/[0-9a-f-]{36}$/i.test(v), 'Must be a web address (https://…).');
import { queryBool } from '../../shared/utils/zod.js';
import { listQuery } from '../../shared/utils/pagination.js';

const cents = z.number().int().min(0).max(1e11);
const qty = z.number().min(0).max(1e9);
export const KINDS = ['GOODS', 'MENU_ITEM', 'SERVICE', 'INGREDIENT', 'ROOM', 'BUNDLE'];

export const categoryBody = z.object({ name: z.string().trim().min(1).max(80), parentId: z.string().uuid().nullable().optional(), icon: z.string().max(40).nullable().optional(), color: z.string().max(20).nullable().optional(), imageUrl: imageUrl.nullable().optional(), sortOrder: z.number().int().default(0), taxGroupId: z.string().uuid().nullable().optional(), isActive: z.boolean().default(true) });
export const categoryUpdate = categoryBody.partial();
export const unitBody = z.object({ code: z.string().trim().min(1).max(12), name: z.string().trim().min(1).max(40), baseCode: z.string().max(12).optional(), factor: z.number().positive().default(1) });

export const productBody = z.object({
  kind: z.enum(KINDS).default('GOODS'), categoryId: z.string().uuid().nullable().optional(), name: z.string().trim().min(1).max(160), kitchenName: z.string().max(80).nullable().optional(),
  description: z.string().max(2000).nullable().optional(), sku: z.string().trim().max(60).nullable().optional(), shortCode: z.string().trim().max(20).nullable().optional(),
  barcode: z.string().trim().max(40).nullable().optional(), plu: z.string().trim().max(10).nullable().optional(), unit: z.string().max(12).default('each'), soldByWeight: z.boolean().default(false),
  priceCents: cents, costCents: cents.default(0), discountPercent: z.number().min(0).max(100).default(0), taxGroupId: z.string().uuid().nullable().optional(),
  trackStock: z.boolean().default(true), lowStockThreshold: qty.default(0), reorderQty: qty.default(0), isQuickKey: z.boolean().default(false), isAvailable: z.boolean().default(true),
  ageRestricted: z.number().int().min(0).max(25).nullable().optional(), stationId: z.string().uuid().nullable().optional(), prepMinutes: z.number().int().min(0).max(600).nullable().optional(),
  imageUrl: imageUrl.nullable().optional(), attributes: z.record(z.any()).default({}), sortOrder: z.number().int().default(0), isActive: z.boolean().default(true),
  openingStock: qty.optional(),
  variants: z.array(z.object({ name: z.string().trim().min(1).max(60), sku: z.string().max(60).nullable().optional(), barcode: z.string().max(40).nullable().optional(), priceCents: cents, costCents: cents.default(0), attributes: z.record(z.any()).default({}) })).max(50).optional(),
  modifierGroupIds: z.array(z.string().uuid()).max(20).optional(),
  bundleItems: z.array(z.object({ productId: z.string().uuid(), variantId: z.string().uuid().nullable().optional(), quantity: z.number().positive() })).max(50).optional(),
});
export const productUpdate = productBody.omit({ openingStock: true }).partial().extend({ version: z.number().int().optional() });
export const productListQuery = listQuery.extend({ categoryId: z.string().uuid().optional(), kind: z.enum(KINDS).optional(), available: queryBool.optional(), active: z.enum(['true', 'false', 'all']).default('true') });
export const availabilityBody = z.object({ isAvailable: z.boolean() });
export const variantBody = z.object({ name: z.string().trim().min(1).max(60), sku: z.string().max(60).nullable().optional(), barcode: z.string().max(40).nullable().optional(), priceCents: cents, costCents: cents.default(0), attributes: z.record(z.any()).default({}), isActive: z.boolean().default(true) });
export const modifierGroupBody = z.object({
  name: z.string().trim().min(1).max(60), minSelect: z.number().int().min(0).max(20).default(0), maxSelect: z.number().int().min(1).max(20).default(1), isActive: z.boolean().default(true),
  modifiers: z.array(z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(60), priceCents: z.number().int().min(-1e7).max(1e7).default(0), ingredientProductId: z.string().uuid().nullable().optional(), ingredientQty: z.number().min(0).nullable().optional(), ingredientVariantId: z.string().uuid().nullable().optional(), isActive: z.boolean().default(true) })).max(50),
});
export const lookupQuery = z.object({ code: z.string().trim().min(1).max(60) });
