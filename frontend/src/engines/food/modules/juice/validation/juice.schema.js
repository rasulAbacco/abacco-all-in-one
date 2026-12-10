import { z } from 'zod';
import { toCentsInput } from '../../../../../shared/utils/format.js';
import { MAX_COMBO_PICKS, PRODUCE_UNITS, WASTE_KIND_KEYS, comboProblems } from '../utils/juice.rules.js';

const money = z.union([z.string(), z.number()]).transform((v) => toCentsInput(v)).pipe(z.number().int().min(0, 'Cannot be negative').max(1e9));
const optionalQty = z.union([z.literal(''), z.coerce.number().min(0).max(100000)]).optional().transform((v) => (v === '' || v === undefined ? undefined : v));

/** New produce item (fruit / veg): unit, cost per kg (or each), shelf life, par and opening stock. */
export const produceSchema = z.object({
  name: z.string().trim().min(1, 'Give it a name').max(80),
  unit: z.enum(PRODUCE_UNITS),
  cost: money,
  shelfLifeDays: z.coerce.number().int().min(1, 'At least 1 day').max(60, 'At most 60 days'),
  parQty: optionalQty,
  openingQty: optionalQty,
});
export const toProduceBody = (v) => ({ name: v.name, unit: v.unit, costPerUnitCents: v.cost, shelfLifeDays: v.shelfLifeDays, ...(v.parQty !== undefined ? { parQty: v.parQty } : {}), ...(v.openingQty ? { openingQty: v.openingQty } : {}) });

/** Waste with a reason code; the free-text note is optional. */
export const juiceWasteSchema = z.object({
  productId: z.string().uuid('Pick an item'),
  quantity: z.coerce.number().positive('Quantity must be more than 0').max(100000),
  kind: z.enum(WASTE_KIND_KEYS, { errorMap: () => ({ message: 'Pick a reason' }) }),
  reason: z.string().trim().max(200).optional(),
  batchId: z.string().uuid().optional(),
});

const option = z.object({ key: z.string().min(1, 'Pick an item'), upcharge: money.default(0) });
const slot = z.object({
  label: z.string().trim().min(1, 'Name the choice').max(40),
  count: z.coerce.number().int().min(1).max(MAX_COMBO_PICKS),
  optional: z.boolean().default(false),
  options: z.array(option).min(1, 'Add at least one item'),
});
/** Combo builder: name, deal price, choice slots; option key is "productId|variantId". */
export const comboSchema = z.object({
  name: z.string().trim().min(1, 'Give the combo a name').max(80),
  description: z.string().max(300).optional(),
  price: money.refine((c) => c > 0, 'Set the deal price'),
  slots: z.array(slot).min(1, 'Add at least one choice'),
}).superRefine((v, ctx) => {
  const problems = comboProblems(toComboBody(v).slots);
  if (problems.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['slots'], message: problems[0] });
});
export function toComboBody(v) {
  return {
    name: v.name, ...(v.description ? { description: v.description } : {}), priceCents: v.price,
    slots: v.slots.map((s) => ({ label: s.label, count: Number(s.count) || 1, optional: !!s.optional, options: s.options.filter((o) => o.key).map((o) => { const [productId, variantId] = o.key.split('|'); return { productId, variantId: variantId || null, upchargeCents: o.upcharge || 0 }; }) })),
  };
}
/** Back to the form shape (editing an existing combo). */
export const fromCombo = (c) => ({ name: c.name, description: c.description || '', price: (c.priceCents / 100).toFixed(2), slots: c.slots.map((s) => ({ label: s.label, count: s.count, optional: !!s.optional, options: s.options.map((o) => ({ key: `${o.productId}|${o.variantId || ''}`, upcharge: ((o.upchargeCents || 0) / 100).toFixed(2) })) })) });
