import { z } from 'zod';
import { toCentsInput } from '../../../shared/utils/format.js';

const blankOr = (schema) => z.union([z.literal(''), schema]).optional().default('');

/** Receive dialog: one row per PO line still due. A blank or 0 quantity means "didn't arrive". */
export const receiveSchema = z.object({
  supplierInvoiceNo: z.string().trim().max(60).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
  lines: z.array(z.object({
    poLineId: z.string(),
    remaining: z.number(),
    quantity: blankOr(z.coerce.number({ invalid_type_error: 'Enter a number' }).min(0, '0 or more')),
    unitCost: blankOr(z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Like 12.50')),
    lotNumber: z.string().trim().max(60).optional().default(''),
    expiresAt: blankOr(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  }).superRefine((l, ctx) => {
    if (l.quantity !== '' && Number(l.quantity) > l.remaining + 0.0005) ctx.addIssue({ code: 'custom', path: ['quantity'], message: `Max ${l.remaining}` });
  })),
}).refine((v) => v.lines.some((l) => Number(l.quantity) > 0), { path: ['lines'], message: 'Enter a quantity for at least one item' });

/** PO detail → receive form, either everything still due ("Receive all") or empty quantities. */
export const toReceiveForm = (po, all = true) => ({
  supplierInvoiceNo: '', note: '',
  lines: po.lines.filter((l) => l.remainingQty > 0).map((l) => ({ poLineId: l.id, remaining: l.remainingQty, quantity: all ? l.remainingQty : '', unitCost: (l.unitCostCents / 100).toFixed(2), lotNumber: '', expiresAt: '' })),
});

/** Form → POST /purchasing/orders/:id/receive body: only lines with a quantity. */
export const toReceiveBody = (v) => ({
  ...(v.supplierInvoiceNo ? { supplierInvoiceNo: v.supplierInvoiceNo } : {}),
  ...(v.note ? { note: v.note } : {}),
  lines: v.lines.filter((l) => Number(l.quantity) > 0).map((l) => ({
    poLineId: l.poLineId, quantity: Number(l.quantity),
    ...(l.unitCost !== '' ? { unitCostCents: toCentsInput(l.unitCost) } : {}),
    ...(l.lotNumber ? { lotNumber: l.lotNumber } : {}),
    ...(l.expiresAt ? { expiresAt: l.expiresAt } : {}),
  })),
});
