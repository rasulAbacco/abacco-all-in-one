import { z } from 'zod';
import { toCentsInput } from '../../../shared/utils/format.js';

export const ADJUST_MODES = [
  { value: 'in', label: 'Add stock', hint: 'Delivery or stock received: adds to what is on hand.', reason: 'Stock received' },
  { value: 'set', label: 'Set count', hint: 'After counting the shelf: replaces the on-hand quantity.', reason: 'Stock count' },
  { value: 'out', label: 'Remove', hint: 'Used, returned or moved out: takes away from on hand.', reason: 'Stock removed' },
  { value: 'waste', label: 'Waste', hint: 'Spoiled, expired or damaged: recorded as wastage.', reason: 'Spoiled' },
];

export const adjustSchema = z.object({
  productId: z.string().min(1, 'Pick an item'),
  mode: z.enum(['in', 'set', 'out', 'waste']),
  quantity: z.coerce.number({ invalid_type_error: 'Enter a quantity' }).min(0, 'Must be 0 or more').max(1e9),
  unitCost: z.union([z.literal(''), z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount like 12.50')]).optional().default(''),
  reason: z.string().trim().min(2, 'Add a short reason').max(200),
}).refine((v) => v.mode === 'set' || v.quantity > 0, { path: ['quantity'], message: 'Must be more than 0' });

/** Form values → POST /inventory/adjustments body. */
export function toAdjustBody(v) {
  const mode = v.mode === 'in' || v.mode === 'out' ? 'delta' : v.mode;
  const quantity = v.mode === 'out' ? -Math.abs(v.quantity) : v.quantity;
  return { productId: v.productId, mode, quantity, reason: v.reason, ...(v.mode === 'in' && v.unitCost !== '' ? { unitCostCents: toCentsInput(v.unitCost) } : {}) };
}
