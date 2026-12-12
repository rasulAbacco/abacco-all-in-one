import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { computeBill } from '../../../shared/pricing/pricing.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { buildLines } from '../../../core/orders/orders.pricing.js';
import { createOrderTx } from '../../../core/orders/orders.service.js';
import { takePaymentsTx } from '../../../core/payments/payments.service.js';
import { tradeRepository as repo } from './trade.repository.js';
import { tradeTermsFor } from './tradeAccounts.service.js';
import { CONVERTIBLE, QUOTE_FLOW, quoteStatus, tradeUnitPrice, validUntilFrom } from './trade.rules.js';

const n = (v) => Number(v);
/** Quote shown to the app: money as numbers and the status as of today (open quotes past their date read "expired"). */
const out = (q) => q && ({
  ...q, status: quoteStatus(q), storedStatus: q.status, tradeDiscountPercent: n(q.tradeDiscountPercent),
  subtotalCents: n(q.subtotalCents), discountCents: n(q.discountCents), taxCents: n(q.taxCents), totalCents: n(q.totalCents),
  validUntil: q.validUntil ? q.validUntil.toISOString().slice(0, 10) : null,
});

/**
 * Prices quote lines exactly as a bill would be: catalogue price (or a permitted override), trade price for a
 * contractor, line discount (role limits apply), taxes from the catalogue. Returns the snapshot and totals.
 */
async function priceQuote(tx, ctx, { customerId, lines }) {
  const built = await buildLines(tx, ctx, lines);
  const trade = await tradeTermsFor(tx, ctx, customerId);
  const snap = built.map((l, i) => {
    const overridden = lines[i].priceOverrideCents !== undefined && lines[i].priceOverrideCents !== null;
    const tradePrice = trade && l.productId && !overridden ? tradeUnitPrice(l.unitPriceCents, trade.discountPercent) : null;
    return {
      productId: l.productId, variantId: l.variantId, name: l.name, sku: l.sku, unit: l.unit, soldByWeight: l.soldByWeight, quantity: n(l.quantity),
      unitPriceCents: tradePrice ?? n(l.unitPriceCents), regularPriceCents: tradePrice !== null && tradePrice !== n(l.unitPriceCents) ? n(l.unitPriceCents) : null,
      priceNote: tradePrice !== null && tradePrice !== n(l.unitPriceCents) ? `Trade price (${trade.discountPercent}% off)` : null,
      discountPercent: n(l.discountPercent || 0), taxRates: l.taxRates, notes: l.notes || null,
    };
  });
  const bill = computeBill({
    lines: snap.map((l) => ({ quantity: l.quantity, unitPriceCents: l.unitPriceCents, discountPercent: l.discountPercent, taxRates: l.taxRates })),
    pricesIncludeTax: !!ctx.settings?.pricesIncludeTax, roundingIncrementCents: 1,
  });
  const tradeSaving = snap.reduce((s, l) => s + (l.regularPriceCents ? Math.round((l.regularPriceCents - l.unitPriceCents) * l.quantity) : 0), 0);
  return {
    lines: snap.map((l, i) => ({ ...l, lineSubtotalCents: bill.lines[i].lineSubtotalCents, lineDiscountCents: bill.lines[i].lineDiscountCents, taxCents: bill.lines[i].taxCents, totalCents: bill.lines[i].totalCents })),
    tradeDiscountPercent: trade?.discountPercent || 0,
    subtotalCents: bill.subtotalCents, discountCents: bill.lineDiscountCents + tradeSaving, taxCents: bill.taxCents, totalCents: bill.totalCents, taxBreakdown: bill.taxBreakdown,
  };
}

async function customerFields(tx, ctx, input) {
  if (!input.customerId) return { customerId: null, customerName: input.customerName || null, customerPhone: input.customerPhone || null };
  const c = await repo.customer(tx, ctx, input.customerId);
  if (!c) throw new NotFoundError('Customer');
  return { customerId: c.id, customerName: input.customerName || c.company || c.name, customerPhone: input.customerPhone || c.phone };
}

async function mustGet(tx, ctx, id) {
  const q = await repo.quote(tx, ctx, id);
  if (!q) throw new NotFoundError('Quote');
  return q;
}

/** Line input for the bill: the quoted prices are applied by the order hook (quotePriceLines) from the saved quote. */
const orderLines = (q) => q.lines.map((l) => (l.productId
  ? { productId: l.productId, variantId: l.variantId || null, quantity: l.quantity, ...(l.discountPercent ? { discountPercent: l.discountPercent } : {}), ...(l.notes ? { notes: l.notes } : {}) }
  : { name: l.name, quantity: l.quantity, priceOverrideCents: l.unitPriceCents, ...(l.discountPercent ? { discountPercent: l.discountPercent } : {}) }));

export const quotesService = {
  list: (ctx, query) => withTenant(ctx, async (tx) => {
    const rows = (await repo.quotes(tx, ctx, { ...query, status: query.status === 'expired' ? undefined : query.status })).map(out);
    return { data: query.status === 'expired' ? rows.filter((r) => r.status === 'expired') : rows };
  }),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const q = await mustGet(tx, ctx, id);
    const order = q.orderId ? await tx.order.findFirst({ where: { businessId: ctx.businessId, id: q.orderId }, select: { id: true, number: true, status: true, totalCents: true, paidCents: true } }) : null;
    const invoice = q.orderId ? await tx.invoice.findFirst({ where: { businessId: ctx.businessId, orderId: q.orderId }, select: { id: true, number: true } }) : null;
    return { data: { ...out(q), order, invoice } };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    const who = await customerFields(tx, ctx, input);
    const priced = await priceQuote(tx, ctx, { customerId: who.customerId, lines: input.lines });
    const number = await nextNumber(tx, ctx.businessId, 'quote', ctx.settings?.quotePrefix || 'QT');
    const q = await repo.createQuote(tx, ctx, { number, ...who, status: 'draft', validUntil: new Date(input.validUntil || validUntilFrom()), notes: input.notes || null, ...priced });
    await writeAudit(tx, ctx, 'quote.created', { entity: 'quote', entityId: q.id, meta: { number, totalCents: priced.totalCents } });
    return { data: out(q) };
  }),
  /** Change the lines / customer / notes of an open quote. Prices are worked out again (this also renews an expired quote). */
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const q = await mustGet(tx, ctx, id);
    if (!CONVERTIBLE.includes(q.status) && q.status !== 'declined') throw new BusinessRuleError(`A ${q.status} quote cannot be changed.`, 'QUOTE_CLOSED');
    const who = input.customerId !== undefined || input.customerName !== undefined ? await customerFields(tx, ctx, { ...q, ...input }) : {};
    const customerId = who.customerId !== undefined ? who.customerId : q.customerId;
    const priced = await priceQuote(tx, ctx, { customerId, lines: input.lines || orderLines(q) });
    const expired = quoteStatus(q) === 'expired';
    const validUntil = input.validUntil ? new Date(input.validUntil) : expired ? new Date(validUntilFrom()) : undefined;
    const saved = await repo.updateQuote(tx, ctx, id, { ...who, ...priced, ...(input.notes !== undefined ? { notes: input.notes } : {}), ...(validUntil ? { validUntil } : {}), ...(q.status === 'declined' ? { status: 'draft' } : {}) });
    await writeAudit(tx, ctx, 'quote.updated', { entity: 'quote', entityId: id, meta: { number: q.number, totalCents: priced.totalCents, renewed: expired } });
    return { data: out(saved) };
  }),
  setStatus: (ctx, id, { status }) => withTenant(ctx, async (tx) => {
    const q = await mustGet(tx, ctx, id);
    if (!QUOTE_FLOW[q.status]?.includes(status)) throw new BusinessRuleError(`Cannot move a ${q.status} quote to ${status}.`, 'BAD_QUOTE_TRANSITION');
    if (status === 'accepted' && quoteStatus(q) === 'expired') throw new BusinessRuleError('This quote has expired. Update it to renew the prices first.', 'QUOTE_EXPIRED');
    const saved = await repo.updateQuote(tx, ctx, id, { status });
    await writeAudit(tx, ctx, `quote.${status}`, { entity: 'quote', entityId: id, meta: { number: q.number } });
    return { data: out(saved) };
  }),

  /**
   * Quote → bill at the quoted prices. settle 'account': charged to the contractor's account at once (credit limit
   * checked) and the invoice is issued. settle 'till': the bill is parked as "Quote QT-…" for the till to take payment
   * (cash, card, part payment), where the invoice is issued when it is paid.
   */
  convert: (ctx, id, { settle, registerId }) => withTenant(ctx, async (tx) => {
    const q = await mustGet(tx, ctx, id);
    if (q.status === 'converted') throw new BusinessRuleError(`Quote ${q.number} is already invoiced.`, 'QUOTE_CONVERTED');
    if (!CONVERTIBLE.includes(q.status)) throw new BusinessRuleError(`A ${q.status} quote cannot be invoiced.`, 'QUOTE_CLOSED');
    if (quoteStatus(q) === 'expired') throw new BusinessRuleError('This quote has expired. Update it to renew the prices first.', 'QUOTE_EXPIRED');
    if (settle === 'account' && !q.customerId) throw new BusinessRuleError('Pick the contractor on the quote to charge their account.', 'CUSTOMER_REQUIRED');
    if (!q.lines.length) throw new BusinessRuleError('Add items to the quote first.', 'EMPTY_QUOTE');
    // Claim the quote first: a second click (or a second clerk) gets "already invoiced", never a second bill.
    if ((await repo.claimForConvert(tx, ctx, id, CONVERTIBLE)).count !== 1) throw new BusinessRuleError(`Quote ${q.number} is already invoiced.`, 'QUOTE_CONVERTED');
    const { order } = await createOrderTx(tx, ctx, {
      orderType: 'COUNTER', channel: 'pos', registerId, customerId: q.customerId, customerName: q.customerName, customerPhone: q.customerPhone,
      lines: orderLines(q), extraChargesCents: 0, holdLabel: settle === 'till' ? `Quote ${q.number}` : undefined,
      notes: q.notes || undefined, meta: { quoteId: q.id, quoteNumber: q.number },
    });
    let bill = order;
    if (settle === 'account') bill = (await takePaymentsTx(tx, ctx, order.id, [{ method: 'HOUSE_ACCOUNT', amountCents: Number(order.totalCents) }])).order;
    await repo.updateQuote(tx, ctx, id, { orderId: order.id });
    const invoice = settle === 'account' ? await tx.invoice.findFirst({ where: { businessId: ctx.businessId, orderId: order.id }, select: { id: true, number: true } }) : null;
    await writeAudit(tx, ctx, 'quote.converted', { entity: 'quote', entityId: id, meta: { number: q.number, orderId: order.id, settle, invoice: invoice?.number } });
    return { data: { quote: out(await repo.quote(tx, ctx, id)), order: { id: bill.id, number: bill.number, status: bill.status, totalCents: Number(bill.totalCents) }, invoice } };
  }),
};
