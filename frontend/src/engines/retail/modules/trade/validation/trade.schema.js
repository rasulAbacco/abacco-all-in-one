import { z } from 'zod';
import { toCentsInput } from '../../../../../shared/utils/format.js';
import { MAX_TRADE_DISCOUNT, measureKind, roundQty } from '../utils/trade.rules.js';

const optText = (max) => z.string().trim().max(max).optional().transform((v) => v || null);
const amount = z.union([z.string(), z.number()]).transform((v) => (v === '' || v === undefined ? 0 : toCentsInput(v))).pipe(z.number().int().min(0, 'Cannot be negative').max(1e11));

/** Contractor / trade account form: business details, trade discount, payment terms and credit limit. */
export const tradeAccountSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  company: optText(120), phone: optText(30), taxId: optText(40), contactName: optText(120), notes: optText(1000),
  email: z.union([z.literal(''), z.string().trim().email('Not a valid e-mail')]).optional().transform((v) => v || null),
  discountPercent: z.coerce.number({ invalid_type_error: 'Enter a number' }).min(0, 'Cannot be negative').max(MAX_TRADE_DISCOUNT, `At most ${MAX_TRADE_DISCOUNT}%`),
  termsDays: z.coerce.number({ invalid_type_error: 'Enter a number' }).int('Whole days').min(0).max(180, 'At most 180 days'),
  creditLimit: amount,
  isActive: z.boolean().default(true),
});
export const toTradeBody = ({ creditLimit, ...v }) => ({ ...v, creditLimitCents: creditLimit });
export const tradeFormDefaults = (a) => (a ? {
  name: a.name, company: a.company || '', phone: a.phone || '', email: a.email || '', taxId: a.taxId || '', contactName: a.contactName || '', notes: a.notes || '',
  discountPercent: a.discountPercent, termsDays: a.termsDays, creditLimit: a.creditLimitCents ? (a.creditLimitCents / 100).toFixed(2) : '', isActive: a.isActive,
} : { name: '', company: '', phone: '', email: '', taxId: '', contactName: '', notes: '', discountPercent: 10, termsDays: 30, creditLimit: '', isActive: true });

/**
 * Quantity typed for a line: cut / weighed items take up to 3 decimals (2.5 m, 0.75 kg), everything else whole units.
 * Returns { quantity } or { error }.
 */
export function parseLineQty(text, unit) {
  const q = Number(String(text).replace(',', '.'));
  if (!Number.isFinite(q) || q <= 0) return { error: 'Enter a quantity above 0' };
  if (q > 100000) return { error: 'Too large' };
  if (!measureKind(unit) && unit === 'each' && !Number.isInteger(q)) return { error: 'Sold in whole units' };
  return { quantity: roundQty(q) };
}
