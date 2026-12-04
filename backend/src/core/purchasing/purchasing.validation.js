import { z } from 'zod';
import { listQuery } from '../../shared/utils/pagination.js';

export const PO_STATUSES = ['draft', 'submitted', 'approved', 'ordered', 'partial', 'received', 'closed', 'cancelled'];

const qty = z.number().positive('Quantity must be more than 0').max(1e7);
const cents = z.number().int().min(0).max(1e10);
/** GST / tax rate in percent (0–100, up to 4 decimals). */
const rate = z.number().min(0).max(100).default(0);
const day = z.string().date();
const text = (max) => z.string().trim().max(max);

const line = z.object({ productId: z.string().uuid(), quantity: qty, unitCostCents: cents, taxRate: rate });
export const poBody = z.object({
  supplierId: z.string().uuid(),
  expectedAt: day.nullable().optional(),
  reference: text(60).nullable().optional(),
  notes: text(1000).nullable().optional(),
  lines: z.array(line).min(1, 'Add at least one item').max(500),
});
export const poUpdate = poBody.partial().extend({ version: z.number().int() });
/** Legacy single status endpoint (kept for API clients); the screens use the action endpoints below. */
export const poStatusBody = z.object({ status: z.enum(['submitted', 'approved', 'ordered', 'cancelled']), reason: text(300).optional() });
export const poReasonBody = z.object({ reason: text(300).min(2, 'Add a short reason') });
export const poNoteBody = z.object({ note: text(300).optional() }).default({});
export const poListQuery = listQuery.extend({
  status: z.string().max(80).optional().refine((v) => !v || v.split(',').every((s) => PO_STATUSES.includes(s)), 'Unknown status'),
  supplierId: z.string().uuid().optional(),
});

const receiveLine = z.object({
  poLineId: z.string().uuid(),
  quantity: qty,
  unitCostCents: cents.optional(),
  lotNumber: text(60).optional(),
  expiresAt: day.optional(),
});
/** Receive against a purchase order: only the lines that arrived, in any quantity up to what is still due. */
export const poReceiveBody = z.object({
  supplierInvoiceNo: text(60).optional(),
  note: text(500).optional(),
  lines: z.array(receiveLine).min(1, 'Enter a quantity for at least one item').max(500),
}).refine((v) => new Set(v.lines.map((l) => l.poLineId)).size === v.lines.length, { message: 'Each order line can appear once', path: ['lines'] });

/** Goods receipt without (or with) a PO, e.g. a walk-in delivery. */
export const receiptBody = z.object({
  poId: z.string().uuid().optional(), supplierId: z.string().uuid(), supplierInvoiceNo: text(60).optional(), note: text(500).optional(),
  lines: z.array(z.object({ poLineId: z.string().uuid().optional(), productId: z.string().uuid(), quantity: qty, unitCostCents: cents, lotNumber: text(60).optional(), expiresAt: day.optional() })).min(1).max(500),
});

/** Reorder: suggestions for low stock (or the given items) and draft POs from the chosen lines. */
export const reorderQuery = z.object({ productIds: z.string().max(20000).optional().transform((s) => (s ? s.split(',').filter(Boolean) : undefined)).pipe(z.array(z.string().uuid()).max(500).optional()) });
export const reorderBody = z.object({
  lines: z.array(z.object({ productId: z.string().uuid(), supplierId: z.string().uuid(), quantity: qty, unitCostCents: cents, note: text(200).optional() })).min(1).max(500),
});
