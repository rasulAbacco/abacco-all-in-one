import { z } from 'zod';
import { toCentsInput } from '../../../shared/utils/format.js';

const money = z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount like 12.50');
/** India GST slabs (GST 2.0). The PO form takes its rate suggestions from shared/utils/taxTerms.js by currency. */
export const GST_RATES = [0, 5, 18, 40];

export const poLineSchema = z.object({
  productId: z.string().min(1, 'Pick an item'),
  quantity: z.coerce.number({ invalid_type_error: 'Enter a quantity' }).positive('More than 0').max(1e7),
  unitCost: money,
  taxRate: z.coerce.number({ invalid_type_error: 'Enter a rate' }).min(0, '0–100').max(100, '0–100'),
});

export const poSchema = z.object({
  supplierId: z.string().min(1, 'Pick a supplier'),
  expectedAt: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')]).optional().default(''),
  reference: z.string().trim().max(60).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  lines: z.array(poLineSchema).min(1, 'Add at least one item').max(500),
}).superRefine((v, ctx) => {
  const seen = new Set();
  v.lines.forEach((l, i) => {
    if (l.productId && seen.has(l.productId)) ctx.addIssue({ code: 'custom', path: ['lines', i, 'productId'], message: 'Already on this order' });
    seen.add(l.productId);
  });
});

export const emptyLine = (p) => ({ productId: p?.id || '', quantity: '', unitCost: p ? (Number(p.costCents || 0) / 100).toFixed(2) : '', taxRate: 0 });

/** Saved PO → form values. */
export const toPoForm = (po, supplierId = '') => (po ? {
  supplierId: po.supplierId, expectedAt: po.expectedAt ? String(po.expectedAt).slice(0, 10) : '', reference: po.reference || '', notes: po.notes || '',
  lines: po.lines.map((l) => ({ productId: l.productId, quantity: String(l.quantity), unitCost: (l.unitCostCents / 100).toFixed(2), taxRate: l.taxRate })),
} : { supplierId, expectedAt: '', reference: '', notes: '', lines: [emptyLine()] });

/** Form values → POST / PATCH body (money in cents; blank optional fields cleared). */
export const toPoBody = (v) => ({
  supplierId: v.supplierId, expectedAt: v.expectedAt || null, reference: v.reference || null, notes: v.notes || null,
  lines: v.lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity), unitCostCents: toCentsInput(l.unitCost), taxRate: Number(l.taxRate) })),
});
