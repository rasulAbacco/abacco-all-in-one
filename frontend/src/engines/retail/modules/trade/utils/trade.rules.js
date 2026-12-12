/**
 * Hardware store trade counter rules: selling by length or weight, contractor (trade) account pricing and standing,
 * and quotes. Pure functions, no imports: synced to the frontend (scripts/sync-shared.js) so the till, the quote
 * screen and the server work prices and limits out the same way.
 */

/** Units an item can be cut or weighed in. Anything else is sold in whole units. */
export const LENGTH_UNITS = ['m', 'ft', 'cm'];
export const WEIGHT_UNITS = ['kg', 'g', 'lb'];

/** 'length' for cut-to-length items (cable, pipe, rope, chain), 'weight' for loose items (nails, screws by the kg), else null. */
export function measureKind(unit) {
  const u = String(unit || '').toLowerCase();
  if (LENGTH_UNITS.includes(u)) return 'length';
  if (WEIGHT_UNITS.includes(u)) return 'weight';
  return null;
}

/** Quick buttons on the till's "cut / weigh" dialog. */
export const MEASURE_PRESETS = { length: [0.5, 1, 2, 5, 10, 25], weight: [0.25, 0.5, 1, 2, 5] };

/** Quantities are kept to 3 decimals (stock is DECIMAL(14,3)): 1.25 m, 0.375 kg. */
export const roundQty = (q) => Math.round(Number(q) * 1000) / 1000;

/** Line amount for a measured quantity, to the cent: 2.5 m × ₹45.00 = ₹112.50. */
export const measuredAmountCents = (quantity, unitPriceCents) => Math.round(roundQty(quantity) * Number(unitPriceCents));

/** The most a trade discount may be (anything above needs a price override on the bill itself). */
export const MAX_TRADE_DISCOUNT = 50;
export const DEFAULT_TERMS_DAYS = 30;

/** Trade price of one unit: list price less the account's trade discount, to the cent. */
export function tradeUnitPrice(listCents, discountPercent) {
  const pct = Math.min(Math.max(Number(discountPercent) || 0, 0), MAX_TRADE_DISCOUNT);
  return Math.round((Number(listCents) * (100 - pct)) / 100);
}

/**
 * Oldest unpaid charge on a running account. Payments settle the oldest charges first (first in, first out).
 * entries: house-ledger rows, any order ({ amount: +charge / −payment, createdAt }). Returns a Date or null.
 */
export function oldestUnpaidCharge(entries) {
  const rows = [...(entries || [])].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const open = []; // [{ at, left }]
  let credit = 0;
  for (const e of rows) {
    const amt = Number(e.amount);
    if (amt > 0) {
      let left = amt;
      const use = Math.min(credit, left); credit -= use; left -= use;
      if (left > 0) open.push({ at: new Date(e.createdAt), left });
    } else if (amt < 0) {
      let pay = -amt;
      while (pay > 0 && open.length) {
        const use = Math.min(open[0].left, pay);
        open[0].left -= use; pay -= use;
        if (open[0].left <= 0) open.shift();
      }
      credit += pay;
    }
  }
  return open.length ? open[0].at : null;
}

const DAY = 86400000;

/**
 * Account standing for a contractor: what they owe, how much credit is left, and whether payment is overdue
 * (the oldest unpaid charge is older than their payment terms).
 * status: 'ok' | 'near_limit' (80%+ of the limit used) | 'over_limit' | 'overdue' (overdue wins over the limit states).
 */
export function accountStanding({ balanceCents, creditLimitCents, termsDays = DEFAULT_TERMS_DAYS, oldestUnpaidAt, now = new Date() }) {
  const owed = Number(balanceCents) || 0;
  const limit = Number(creditLimitCents) || 0;
  const availableCents = limit > 0 ? Math.max(limit - owed, 0) : null; // null = no limit set
  const dueAt = oldestUnpaidAt && owed > 0 ? new Date(new Date(oldestUnpaidAt).getTime() + Number(termsDays) * DAY) : null;
  const overdueDays = dueAt && now > dueAt ? Math.floor((now - dueAt) / DAY) : 0;
  let status = 'ok';
  if (limit > 0 && owed > limit) status = 'over_limit';
  else if (limit > 0 && owed >= limit * 0.8) status = 'near_limit';
  if (overdueDays > 0) status = 'overdue';
  return { balanceCents: owed, creditLimitCents: limit, availableCents, dueAt, overdueDays, status };
}

/** Does a charge of `amountCents` fit the account? (The server checks again when the charge is posted.) */
export const fitsCredit = (standing, amountCents) => standing.availableCents === null || Number(amountCents) <= standing.availableCents;

export const STANDING_LABEL = { ok: 'In good standing', near_limit: 'Near credit limit', over_limit: 'Over credit limit', overdue: 'Payment overdue' };

/** Ageing buckets for a statement, by days past due: current, 1–30, 31–60, 61–90, 90+. */
export function ageingBucket(overdueDays) {
  if (overdueDays <= 0) return 'current';
  if (overdueDays <= 30) return 'd30';
  if (overdueDays <= 60) return 'd60';
  if (overdueDays <= 90) return 'd90';
  return 'd90plus';
}

// ── Quotes / estimates ──
export const QUOTE_VALID_DAYS = 15;
export const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'converted', 'cancelled'];
/** Allowed manual moves. "converted" is set only by converting the quote into a bill. */
export const QUOTE_FLOW = { draft: ['sent', 'accepted', 'cancelled'], sent: ['accepted', 'declined', 'cancelled'], accepted: ['sent', 'cancelled'], declined: ['sent', 'cancelled'], converted: [], cancelled: [] };
export const QUOTE_LABEL = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', declined: 'Declined', converted: 'Invoiced', cancelled: 'Cancelled', expired: 'Expired' };

/** Statuses that can still become a bill. */
export const CONVERTIBLE = ['draft', 'sent', 'accepted'];

/** Status to show: an open quote past its valid-until date reads "expired" (it can be re-priced to renew it). */
export function quoteStatus(quote, now = new Date()) {
  if (!CONVERTIBLE.includes(quote.status) || !quote.validUntil) return quote.status;
  const end = new Date(quote.validUntil);
  end.setUTCHours(23, 59, 59, 999);
  return now > end ? 'expired' : quote.status;
}

/** Valid-until date (YYYY-MM-DD) `days` from `from`. */
export function validUntilFrom(from = new Date(), days = QUOTE_VALID_DAYS) {
  return new Date(new Date(from).getTime() + days * DAY).toISOString().slice(0, 10);
}
