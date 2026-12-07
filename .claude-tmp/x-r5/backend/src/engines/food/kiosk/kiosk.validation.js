import { z } from 'zod';

const uuid = z.string().uuid();

/** A guest only chooses what and how many; prices, taxes and offers are always worked out on the server. */
export const selfOrderLine = z.object({
  productId: uuid, variantId: uuid.nullable().optional(), modifierIds: z.array(uuid).max(20).default([]),
  quantity: z.number().int().min(1).max(50), notes: z.string().trim().max(140).optional(),
}).strict();

export const placeOrderBody = z.object({
  clientId: z.string().regex(/^[\w-]{8,64}$/),
  orderType: z.enum(['DINE_IN', 'TAKEAWAY']).optional(),
  customerName: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(200).optional(),
  // Table tent / pager number the guest picked up (kiosk dine-in), shown on the order card and kitchen ticket.
  tent: z.string().trim().max(10).optional(),
  // Kiosk: 'card' on the reader next to the kiosk, or 'counter'. Table QR ignores it (paid at the table).
  payment: z.enum(['card', 'phone', 'counter']).optional(),
  lines: z.array(selfOrderLine).min(1).max(40),
}).strict();

export const orderParams = z.object({ orderId: uuid });
export const tableRequestBody = z.object({ kind: z.enum(['waiter', 'bill']) }).strict();
export const qrQuery = z.object({ origin: z.string().url().max(200).optional() });
export const cancelPaymentBody = z.object({ payAtCounter: z.boolean().default(false) }).strict();

/** Start paying: card on the reader (default) or a QR for the guest's phone. */
export const startPaymentBody = z.object({ method: z.enum(['card', 'phone']).default('card') }).strict().default({ method: 'card' });
