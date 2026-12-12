import { z } from 'zod';
import { lineInput } from '../../../core/orders/orders.validation.js';
import { CONVERTIBLE, MAX_TRADE_DISCOUNT, QUOTE_STATUSES } from './trade.rules.js';

const uuid = z.string().uuid();
const day = z.string().date();
const text = (max) => z.string().trim().max(max);

/** Trade terms: discount off list, payment terms, credit limit, plus the contractor's business details. */
export const tradeTerms = z.object({
  discountPercent: z.number().min(0).max(MAX_TRADE_DISCOUNT).optional(),
  termsDays: z.number().int().min(0).max(180).optional(),
  creditLimitCents: z.number().int().min(0).max(1e11).optional(),
  contactName: text(120).nullable().optional(), notes: text(1000).nullable().optional(), isActive: z.boolean().optional(),
  company: text(120).nullable().optional(), phone: text(30).nullable().optional(), email: z.string().email().nullable().optional(),
  taxId: text(40).nullable().optional(), code: text(30).nullable().optional(), name: text(120).min(1).optional(),
});
export const openTradeAccount = tradeTerms.extend({ name: text(120).min(1, 'Name is required') });
export const tradeListQuery = z.object({ includeInactive: z.coerce.boolean().optional() });
export const statementQuery = z.object({ from: day.optional(), to: day.optional() });

const quoteLine = lineInput;
export const quoteBody = z.object({
  customerId: uuid.nullable().optional(), customerName: text(120).optional(), customerPhone: text(30).optional(),
  validUntil: day.optional(), notes: text(2000).nullable().optional(), lines: z.array(quoteLine).min(1, 'Add at least one item').max(300),
});
export const quoteUpdate = quoteBody.partial();
export const quoteListQuery = z.object({ status: z.enum([...QUOTE_STATUSES, 'expired']).optional(), customerId: uuid.optional(), q: text(60).optional() });
export const quoteStatusBody = z.object({ status: z.enum(QUOTE_STATUSES.filter((s) => s !== 'converted')) });
export const convertBody = z.object({ settle: z.enum(['account', 'till']), registerId: uuid.optional() });
export { CONVERTIBLE };
