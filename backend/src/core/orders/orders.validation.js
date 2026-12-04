import { z } from 'zod';
import { listQuery } from '../../shared/utils/pagination.js';

const uuid = z.string().uuid();
const cents = z.number().int().min(0).max(1e11);
export const ORDER_TYPES = ['COUNTER', 'DINE_IN', 'TAKEAWAY', 'DELIVERY', 'TAB', 'ONLINE', 'PICKUP', 'ROOM_CHARGE', 'WHOLESALE', 'SERVICE'];
export const ORDER_STATUSES = ['OPEN', 'HELD', 'PARTIALLY_PAID', 'PAID', 'VOIDED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'MERGED'];
// EBT_SNAP pays only for SNAP-eligible items (product attribute `snap`); EBT_CASH is a general benefit tender.
export const PAYMENT_METHODS = ['CASH', 'CARD', 'UPI', 'MOBILE_WALLET', 'CHECK', 'GIFT_CARD', 'HOUSE_ACCOUNT', 'LOYALTY', 'STORE_CREDIT', 'BANK_TRANSFER', 'EBT_SNAP', 'EBT_CASH', 'MARKETPLACE', 'OTHER'];

export const lineInput = z.object({
  productId: uuid.nullable().optional(), variantId: uuid.nullable().optional(),
  name: z.string().trim().max(160).optional(), quantity: z.number().positive().max(100000),
  modifierIds: z.array(uuid).max(40).default([]), priceOverrideCents: cents.nullable().optional(),
  discountPercent: z.number().min(0).max(100).optional(), notes: z.string().max(300).optional(),
  seat: z.number().int().min(0).max(100).optional(), course: z.number().int().min(0).max(10).optional(), taxExempt: z.boolean().optional(),
  // Kitchen station override (restaurants): send this item to that station instead of the menu's routing.
  stationId: uuid.nullable().optional(),
}).refine((l) => l.productId || l.name, { message: 'productId or name (open item) is required' });

export const billDiscount = z.object({ type: z.enum(['percent', 'amount']), value: z.number().min(0).max(1e11), reason: z.string().trim().max(200).optional() }).nullable();

export const createOrderBody = z.object({
  clientId: z.string().min(8).max(64).optional(), orderType: z.enum(ORDER_TYPES).default('COUNTER'), channel: z.string().max(30).default('pos'),
  tableId: uuid.nullable().optional(), guests: z.number().int().min(0).max(500).optional(), registerId: uuid.nullable().optional(),
  customerId: uuid.nullable().optional(), customerName: z.string().max(120).optional(), customerPhone: z.string().max(30).optional(),
  notes: z.string().max(1000).optional(), holdLabel: z.string().max(60).optional(), lines: z.array(lineInput).max(500).default([]),
  billDiscount: billDiscount.optional(), couponCode: z.string().trim().min(1).max(30).optional(), serviceChargeRate: z.number().min(0).max(50).optional(), extraChargesCents: cents.default(0),
  deliveryChannelId: uuid.nullable().optional(), externalRef: z.string().max(80).optional(), meta: z.record(z.any()).default({}),
  sendToKitchen: z.boolean().default(false), wasOffline: z.boolean().default(false), soldAt: z.string().datetime().optional(),
});
export const updateOrderBody = z.object({
  version: z.number().int().optional(), orderType: z.enum(ORDER_TYPES).optional(), guests: z.number().int().min(0).max(500).optional(),
  customerId: uuid.nullable().optional(), customerName: z.string().max(120).nullable().optional(), customerPhone: z.string().max(30).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(), serviceChargeRate: z.number().min(0).max(50).optional(), extraChargesCents: cents.optional(),
  serverId: uuid.optional(), registerId: uuid.nullable().optional(), meta: z.record(z.any()).optional(),
});
export const addLinesBody = z.object({ lines: z.array(lineInput).min(1).max(200), sendToKitchen: z.boolean().default(false) });
export const updateLineBody = z.object({ quantity: z.number().positive().max(100000).optional(), notes: z.string().max(300).nullable().optional(), discountPercent: z.number().min(0).max(100).optional(), seat: z.number().int().min(0).max(100).optional(), course: z.number().int().min(0).max(10).optional() });
export const compBody = z.object({ reason: z.string().trim().min(2).max(200) });
export const voidBody = z.object({ reason: z.string().trim().min(2).max(200) });
export const discountBody = z.object({ discount: billDiscount });
export const couponBody = z.object({ code: z.string().trim().min(1).max(30).nullable() });
export const holdBody = z.object({ label: z.string().trim().max(60).optional() });
export const splitBody = z.object({ lineIds: z.array(uuid).min(1).max(200) });
export const mergeBody = z.object({ sourceOrderIds: z.array(uuid).min(1).max(20) });
export const sendBody = z.object({ lineIds: z.array(uuid).max(200).optional() });

const tender = z.object({
  method: z.enum(PAYMENT_METHODS), amountCents: z.number().int().positive().max(1e11), tenderedCents: cents.optional(), tipCents: cents.default(0),
  reference: z.string().trim().max(80).optional(), cardLast4: z.string().regex(/^\d{4}$/).optional(), splitLabel: z.string().max(40).optional(),
  giftCardCode: z.string().trim().max(40).optional(), points: z.number().int().positive().optional(), provider: z.string().max(20).default('manual'),
});
export const payBody = z.object({ payments: z.array(tender).min(1).max(20), customerId: uuid.optional() });
export const checkoutBody = createOrderBody.extend({ lines: z.array(lineInput).min(1).max(500), payments: z.array(tender).max(20).default([]) });
export const refundBody = z.object({
  lines: z.array(z.object({ orderLineId: uuid, quantity: z.number().positive() })).max(500).optional(), all: z.boolean().default(false),
  method: z.enum(['CASH', 'CARD', 'UPI', 'MOBILE_WALLET', 'STORE_CREDIT', 'GIFT_CARD', 'HOUSE_ACCOUNT', 'ORIGINAL', 'OTHER']).default('ORIGINAL'),
  reason: z.string().trim().min(2).max(200), restock: z.boolean().default(true), giftCardCode: z.string().max(40).optional(),
}).refine((b) => b.all || (b.lines && b.lines.length), { message: 'Choose items to refund or set all=true' });
export const exchangeBody = z.object({
  returnLines: z.array(z.object({ orderLineId: uuid, quantity: z.number().positive() })).min(1).max(200), newLines: z.array(lineInput).min(1).max(200),
  reason: z.string().trim().min(2).max(200), restock: z.boolean().default(true), registerId: uuid.nullable().optional(),
  differenceMethod: z.enum(['CASH', 'CARD', 'UPI', 'MOBILE_WALLET', 'STORE_CREDIT']).default('CASH'),
});
export const orderListQuery = listQuery.extend({ status: z.string().max(120).optional(), orderType: z.enum(ORDER_TYPES).optional(), from: z.string().optional(), to: z.string().optional(), tableId: uuid.optional(), customerId: uuid.optional(), registerId: uuid.optional() });
export const giftCardBody = z.object({ code: z.string().trim().min(4).max(40), amountCents: z.number().int().positive().max(1e9), customerId: uuid.nullable().optional(), paidBy: z.enum(['CASH', 'CARD', 'COMPLIMENTARY']).default('CASH') });
