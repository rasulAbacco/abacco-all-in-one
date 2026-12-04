import { z } from 'zod';
import { toCentsInput } from '../../../../../shared/utils/format.js';

const optText = (max) => z.string().trim().max(max).optional().default('');
const optMinutes = z.union([z.literal(''), z.coerce.number().int('Whole minutes').min(0).max(600)]).optional().default('');
const money = z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount like 120 or 120.50');

/** Menu item form (strings from the inputs; toItemBody turns them into the catalog API body). */
export const menuItemSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(160),
  categoryId: z.string().optional().default(''),
  price: money,
  cost: z.union([z.literal(''), money]).optional().default(''),
  sku: optText(60), barcode: optText(40), shortCode: optText(20),
  stationId: z.string().optional().default(''),
  prepMinutes: optMinutes, serveMinutes: optMinutes,
  foodType: z.enum(['', 'veg', 'non_veg', 'egg']).default(''),
  imageUrl: z.union([z.literal(''), z.string().trim().url('Enter a full image URL (https://…)').max(500)]).optional().default(''),
  description: optText(2000),
  isAvailable: z.boolean().default(true),
  isActive: z.boolean().default(true),
  isQuickKey: z.boolean().default(false),
  kind: z.enum(['MENU_ITEM', 'INGREDIENT', 'GOODS']).default('MENU_ITEM'),
  unit: z.string().trim().min(1).max(12).default('each'),
  trackStock: z.boolean().default(false),
  lowStock: z.union([z.literal(''), z.coerce.number().min(0).max(1e9)]).optional().default(''),
  openingStock: z.union([z.literal(''), z.coerce.number().min(0).max(1e9)]).optional().default(''),
});

const orNull = (v) => (v === '' || v === undefined ? null : v);

/** Form values → catalog product body. Food type and serve time live in product.attributes. */
export function toItemBody(v, product) {
  const attributes = { ...(product?.attributes || {}), serveMinutes: orNull(v.serveMinutes) };
  if (v.foodType) Object.assign(attributes, { foodType: v.foodType, veg: v.foodType === 'veg' });
  else { delete attributes.foodType; delete attributes.veg; }
  return {
    name: v.name, categoryId: orNull(v.categoryId), priceCents: toCentsInput(v.price), ...(v.cost !== '' ? { costCents: toCentsInput(v.cost) } : {}),
    sku: orNull(v.sku), barcode: orNull(v.barcode), shortCode: orNull(v.shortCode), stationId: orNull(v.stationId),
    prepMinutes: orNull(v.prepMinutes), imageUrl: orNull(v.imageUrl), description: orNull(v.description),
    isAvailable: v.isAvailable, isActive: v.isActive, isQuickKey: v.isQuickKey, attributes,
    unit: v.unit, trackStock: v.trackStock, lowStockThreshold: v.trackStock && v.lowStock !== '' ? v.lowStock : 0,
    ...(product ? { version: product.version } : { kind: v.kind, ...(v.trackStock && v.openingStock !== '' && v.openingStock > 0 ? { openingStock: v.openingStock } : {}) }),
  };
}

/** Product → form values. */
export function toItemForm(p, foodType, kind) {
  const cents = (c) => (c === null || c === undefined ? '' : (Number(c) / 100).toFixed(2));
  return {
    name: p?.name || '', categoryId: p?.categoryId || '', price: p ? cents(p.priceCents) : '', cost: p && Number(p.costCents) ? cents(p.costCents) : '',
    sku: p?.sku || '', barcode: p?.barcode || '', shortCode: p?.shortCode || '', stationId: p?.stationId || '',
    prepMinutes: p?.prepMinutes ?? '', serveMinutes: p?.attributes?.serveMinutes ?? '', foodType: foodType || '',
    imageUrl: p?.imageUrl || '', description: p?.description || '',
    isAvailable: p ? p.isAvailable : true, isActive: p ? p.isActive : true, isQuickKey: p ? p.isQuickKey : false,
    kind: p?.kind === 'INGREDIENT' || p?.kind === 'GOODS' ? p.kind : (kind || 'MENU_ITEM'), unit: p?.unit || 'each',
    trackStock: p ? !!p.trackStock : kind === 'INGREDIENT', lowStock: p && Number(p.lowStockThreshold) ? Number(p.lowStockThreshold) : '', openingStock: '',
  };
}

/** New add-on group: options typed one per line as "Name, price" (price optional). */
export const extrasGroupSchema = z.object({
  name: z.string().trim().min(1, 'Name the group').max(60),
  minSelect: z.coerce.number().int().min(0).max(20),
  maxSelect: z.coerce.number().int().min(1).max(20),
  options: z.string().trim().min(1, 'Add at least one option'),
}).refine((v) => v.maxSelect >= v.minSelect, { path: ['maxSelect'], message: 'Max must be at least min' });

export function parseOptions(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 50).map((line) => {
    const m = line.match(/^(.*?)(?:[,|]\s*(-?\d+(?:\.\d{1,2})?))?$/);
    return { name: m[1].trim().slice(0, 60), priceCents: m[2] ? Math.round(Number(m[2]) * 100) : 0 };
  }).filter((o) => o.name);
}
