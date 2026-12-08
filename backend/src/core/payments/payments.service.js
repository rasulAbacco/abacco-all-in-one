import { randomInt } from 'node:crypto';
import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { emitEvent, logChange } from '../../shared/events/outbox.js';
import { getPaymentAdapter } from '../../integrations/payments/paymentAdapter.js';
import { writeAudit } from '../audit/audit.service.js';
import { requirePermissionOrOverride } from '../roles-permissions/overrides.service.js';
import { postCustomerLedger } from '../customers/customers.service.js';
import { recordCashMovement, resolveCashSession } from '../cash-register/cash.service.js';
import { paymentsRepository as repo } from './payments.repository.js';
import { orderRecords } from '../orders/orders.service.js';
import { createOrderTx, assertStatus, PAYABLE } from '../orders/orders.service.js';
import { finalizeOrder } from '../orders/orders.finalize.js';

/** Methods that do not need a payment_methods_config row (internal tenders). */
// Internal settlements (no payment-method switch): loyalty, store credit, exchange credit, and orders a delivery
// marketplace collects from the customer and settles with the store (MARKETPLACE).
const INTERNAL = ['LOYALTY', 'STORE_CREDIT', 'EXCHANGE', 'MARKETPLACE'];

/** SNAP-eligible total of an order's active lines (products flagged attributes.snap) minus SNAP already paid on it. */
export async function snapRoomCents(tx, ctx, order, orderId) {
  const lines = (order.lines || await tx.orderLine.findMany({ where: { orderId, businessId: ctx.businessId } })).filter((l) => l.status === 'ACTIVE' && l.productId);
  const products = await tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: [...new Set(lines.map((l) => l.productId))] } }, select: { id: true, attributes: true } });
  const snap = new Set(products.filter((p) => p.attributes?.snap === true).map((p) => p.id));
  const eligible = lines.filter((l) => snap.has(l.productId)).reduce((a, l) => a + Number(l.totalCents), 0);
  const paid = await tx.payment.aggregate({ where: { orderId, businessId: ctx.businessId, method: 'EBT_SNAP', status: 'captured' }, _sum: { amountCents: true } });
  return Math.max(0, eligible - Number(paid._sum.amountCents || 0));
}

async function giftCardDebit(tx, ctx, code, amount, orderId) {
  const rows = await repo.giftCardForUpdate(tx, ctx, code || '');
  const card = rows[0];
  if (!card || !card.is_active) throw new BusinessRuleError('Gift card / store credit not found.', 'GIFT_CARD_NOT_FOUND');
  const balance = Number(card.balance_cents);
  if (balance < amount) throw new BusinessRuleError(`Card balance is only ${(balance / 100).toFixed(2)}.`, 'GIFT_CARD_INSUFFICIENT', { balanceCents: balance });
  await repo.updateGiftCard(tx, ctx, card.id, balance - amount);
  await repo.ledgerEntry(tx, ctx, { giftCardId: card.id, ledger: 'gift_card', type: 'redeem', amount: -amount, balanceAfter: balance - amount, refType: 'order', refId: orderId });
}

export async function giftCardCredit(tx, ctx, { code, amount, refType, refId, customerId }) {
  let rows = await repo.giftCardForUpdate(tx, ctx, code);
  if (!rows.length) {
    await tx.giftCard.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, code, balanceCents: 0, customerId: customerId || null } });
    rows = await repo.giftCardForUpdate(tx, ctx, code);
  }
  const card = rows[0];
  const next = Number(card.balance_cents) + amount;
  await repo.updateGiftCard(tx, ctx, card.id, next);
  await repo.ledgerEntry(tx, ctx, { giftCardId: card.id, customerId: customerId || null, ledger: 'gift_card', type: 'load', amount, balanceAfter: next, refType, refId: refId ? String(refId) : null });
  return { code, balanceCents: next };
}

export const newCreditCode = () => `SC${Array.from({ length: 10 }, () => randomInt(10)).join('')}`;

/**
 * Applies tenders to an order inside a transaction (multi-tender / split payments).
 * Cash may exceed the due amount (change is returned); other tenders may not.
 * When fully paid the order is finalized (stock, invoice, loyalty).
 */
export async function takePaymentsTx(tx, ctx, orderId, tenders, { customerId, soldAt } = {}) {
  const order = await orderRecords.getForUpdate(tx, ctx, orderId);
  assertStatus(order, PAYABLE, 'take payments');
  if (!order.lines.some((l) => l.status === 'ACTIVE')) throw new BusinessRuleError('Add items before taking payment.', 'EMPTY_ORDER');
  if (customerId && customerId !== order.customerId) {
    const c = await repo.customer(tx, ctx, customerId);
    if (!c) throw new NotFoundError('Customer');
    await orderRecords.update(tx, ctx, orderId, { customerId, customerName: order.customerName || c.name, customerPhone: order.customerPhone || c.phone });
    order.customerId = customerId;
  }
  const configs = new Map((await repo.paymentMethods(tx, ctx)).map((m) => [m.method, m]));
  const session = await resolveCashSession(tx, ctx, order.registerId, { required: ctx.settings?.requireCashSession !== false && tenders.some((t) => t.method === 'CASH') });
  let due = order.totalCents - order.paidCents;
  let paid = 0; let change = 0; let tips = 0;
  for (const t of tenders) {
    if (!INTERNAL.includes(t.method)) {
      const cfg = configs.get(t.method);
      if (!cfg || !cfg.isActive) throw new BusinessRuleError(`${t.method} payments are not enabled for this business.`, 'PAYMENT_METHOD_DISABLED', { method: t.method });
    }
    if (t.method === 'MARKETPLACE' && !order.meta?.marketplace) throw new BusinessRuleError('Only marketplace orders are settled by the marketplace.', 'PAYMENT_METHOD_DISABLED', { method: t.method });
    if (due <= 0) throw new BusinessRuleError('The bill is already fully paid.', 'OVERPAYMENT');
    let applied = t.amountCents; let tendered = null; let changeCents = 0;
    if (t.method === 'CASH') {
      tendered = t.tenderedCents ?? t.amountCents;
      if (tendered < Math.min(applied, due)) throw new BusinessRuleError('Cash given is less than the amount.', 'TENDER_SHORT');
      applied = Math.min(applied, due);
      changeCents = tendered - applied;
    } else if (applied > due) {
      throw new BusinessRuleError(`Only ${(due / 100).toFixed(2)} is due.`, 'OVERPAYMENT', { dueCents: due });
    }
    if (t.method === 'EBT_SNAP') {
      // SNAP benefits buy eligible food only: cap at the SNAP-eligible part of the bill not yet paid by SNAP.
      const room = await snapRoomCents(tx, ctx, order, orderId);
      if (applied > room) throw new BusinessRuleError(room > 0 ? `EBT SNAP can pay at most ${(room / 100).toFixed(2)} on this bill (SNAP-eligible items).` : 'Nothing on this bill is SNAP-eligible.', 'SNAP_LIMIT', { maxCents: room });
    }
    let reference = t.reference || null;
    if (t.method === 'GIFT_CARD' || t.method === 'STORE_CREDIT') {
      await giftCardDebit(tx, ctx, t.giftCardCode, applied, orderId);
      reference = t.giftCardCode;
    } else if (t.method === 'HOUSE_ACCOUNT') {
      if (!order.customerId) throw new BusinessRuleError('Attach a customer to charge their account.', 'CUSTOMER_REQUIRED');
      await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'house', type: 'charge', amount: applied, refType: 'order', refId: orderId, enforceCreditLimit: true });
    } else if (t.method === 'LOYALTY') {
      if (!order.customerId) throw new BusinessRuleError('Attach a customer to redeem points.', 'CUSTOMER_REQUIRED');
      const value = Number(ctx.settings?.loyalty?.pointValueCents || 1);
      const points = Math.ceil(applied / value);
      await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'loyalty', type: 'redeem', amount: -points, refType: 'order', refId: orderId });
      reference = `${points} pts`;
    } else if (['CARD', 'UPI', 'MOBILE_WALLET'].includes(t.method)) {
      const res = await getPaymentAdapter(t.provider || configs.get(t.method)?.provider || 'manual').createPayment({ amountCents: applied, method: t.method, reference: t.reference, cardLast4: t.cardLast4, connection: configs.get(t.method)?.config });
      reference = res.reference ?? reference;
    }
    const payment = await repo.createPayment(tx, ctx, {
      orderId, method: t.method, provider: t.provider || 'manual', amountCents: applied, tenderedCents: tendered, changeCents, tipCents: t.tipCents || 0,
      reference, cardLast4: t.cardLast4 || null, splitLabel: t.splitLabel || null, cashSessionId: session?.id ?? null, receivedById: ctx.userId,
    });
    if (t.method === 'CASH' && session) await recordCashMovement(tx, ctx, session.id, { type: 'sale', amountCents: applied + (t.tipCents || 0), refType: 'payment', refId: payment.id });
    due -= applied; paid += applied; change += changeCents; tips += t.tipCents || 0;
  }
  const status = due <= 0 ? order.status : 'PARTIALLY_PAID';
  await orderRecords.update(tx, ctx, orderId, { paidCents: { increment: paid }, changeCents: { increment: change }, tipCents: { increment: tips }, status, cashSessionId: order.cashSessionId ?? session?.id ?? null, version: { increment: 1 } });
  await emitEvent(tx, ctx, 'payment.captured', { orderId, amountCents: paid });
  if (due <= 0) return { order: await finalizeOrder(tx, ctx, orderId, { soldAt }), changeCents: change, dueCents: 0 };
  await logChange(tx, ctx, 'order', orderId, 'update', { paidCents: order.paidCents + paid });
  return { order: await orderRecords.get(tx, ctx, orderId), changeCents: change, dueCents: due };
}

export const paymentsService = {
  pay: (ctx, orderId, { payments, customerId }) => withTenant(ctx, async (tx) => ({ data: await takePaymentsTx(tx, ctx, orderId, payments, { customerId }) })),

  /** One-shot sale (supermarket fast checkout / offline replay): create + pay in a single transaction. */
  checkout: (ctx, input) => withTenant(ctx, async (tx) => {
    const { payments, ...orderInput } = input;
    const { order, replay } = await createOrderTx(tx, ctx, orderInput);
    // No tender: the order stays open, unless nothing is due (e.g. a stamp-card free drink), which closes it as paid.
    if (replay || (!payments.length && Number(order.totalCents) > 0)) return { data: { order, changeCents: order.changeCents ?? 0, dueCents: order.totalCents - order.paidCents }, replay };
    return { data: await takePaymentsTx(tx, ctx, order.id, payments, { soldAt: input.soldAt }) };
  }),

  /** Voids a captured payment on a bill that is not closed yet (wrong tender, card declined later …). */
  voidPayment: (ctx, paymentId, { reason }) => withTenant(ctx, async (tx) => {
    const p = await repo.payment(tx, ctx, paymentId);
    if (!p || p.status !== 'captured') throw new NotFoundError('Payment');
    const order = await orderRecords.getForUpdate(tx, ctx, p.orderId);
    assertStatus(order, PAYABLE, 'have payments voided (refund it instead)');
    if (p.method === 'GIFT_CARD' || p.method === 'STORE_CREDIT') await giftCardCredit(tx, ctx, { code: p.reference, amount: p.amountCents, refType: 'payment_void', refId: p.id });
    if (p.method === 'HOUSE_ACCOUNT') await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'house', type: 'reversal', amount: -p.amountCents, refType: 'payment_void', refId: p.id });
    if (p.method === 'LOYALTY') await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'loyalty', type: 'reversal', amount: parseInt(p.reference, 10) || 0, refType: 'payment_void', refId: p.id });
    if (p.method === 'CASH' && p.cashSessionId) await recordCashMovement(tx, ctx, p.cashSessionId, { type: 'refund', amountCents: p.amountCents + p.tipCents, reason: 'payment void', refType: 'payment', refId: p.id });
    await repo.updatePayment(tx, ctx, p.id, { status: 'voided', voidedAt: new Date() });
    const paidCents = order.paidCents - p.amountCents;
    await orderRecords.update(tx, ctx, order.id, { paidCents, tipCents: { decrement: p.tipCents }, changeCents: { decrement: p.changeCents }, status: paidCents > 0 ? 'PARTIALLY_PAID' : 'OPEN', version: { increment: 1 } });
    await writeAudit(tx, ctx, 'payment.voided', { entity: 'payment', entityId: p.id, before: { method: p.method, amountCents: p.amountCents }, meta: { reason, orderId: order.id } });
    await logChange(tx, ctx, 'order', order.id, 'update', { paidCents });
    return { data: await orderRecords.get(tx, ctx, order.id) };
  }),

  /**
   * Tip adjustment (card slips signed after the sale). Card-type tenders only, while the payment's cash session is
   * still open (or within 24 h when no session). The first entry by the server is allowed with payments.payment.take;
   * changing an already-adjusted tip needs payments.tip.adjust or a manager override. Audited.
   */
  adjustTip: (ctx, paymentId, { tipCents, reason }) => withTenant(ctx, async (tx) => {
    const p = await repo.payment(tx, ctx, paymentId);
    if (!p || p.status !== 'captured') throw new NotFoundError('Payment');
    if (!['CARD', 'MOBILE_WALLET', 'UPI'].includes(p.method)) throw new BusinessRuleError('Only card and wallet tips can be adjusted. Record cash tips on the time clock.', 'TIP_NOT_ADJUSTABLE');
    if (p.cashSessionId) {
      const session = await tx.cashSession.findFirst({ where: { id: p.cashSessionId, businessId: ctx.businessId }, select: { status: true } });
      if (session && session.status !== 'open') throw new BusinessRuleError('The register for this payment is closed. Tips can no longer be changed.', 'TIP_WINDOW_CLOSED');
    } else if (Date.now() - new Date(p.createdAt).getTime() > 24 * 3600000) {
      throw new BusinessRuleError('Tips can be adjusted for 24 hours after the payment.', 'TIP_WINDOW_CLOSED');
    }
    const { approvedBy } = p.tipAdjustedAt ? requirePermissionOrOverride(ctx, 'payments.tip.adjust', { paymentId, tipCents }) : { approvedBy: ctx.userId };
    const delta = tipCents - Number(p.tipCents);
    const out = await repo.updatePayment(tx, ctx, p.id, { tipCents, tipAdjustedAt: new Date(), tipAdjustedById: approvedBy });
    await orderRecords.update(tx, ctx, p.orderId, { tipCents: { increment: delta } });
    await writeAudit(tx, ctx, 'payment.tip.adjusted', { entity: 'payment', entityId: p.id, before: { tipCents: Number(p.tipCents) }, after: { tipCents }, meta: { reason, approvedBy, orderId: p.orderId } });
    await emitEvent(tx, ctx, 'payment.tip.adjusted', { paymentId: p.id, orderId: p.orderId, tipCents });
    return { data: out };
  }),

  methods: (ctx) => withTenant(ctx, async (tx) => ({ data: (await repo.paymentMethods(tx, ctx)).sort((a, b) => a.sortOrder - b.sortOrder) })),
  updateMethod: (ctx, method, input) => withTenant(ctx, async (tx) => {
    const row = await tx.paymentMethodConfig.upsert({ where: { businessId_method: { businessId: ctx.businessId, method } }, update: input, create: { accountId: ctx.accountId, businessId: ctx.businessId, method, label: input.label || method, ...input } });
    await writeAudit(tx, ctx, 'payment.method.updated', { entity: 'payment_method', entityId: row.id, after: { method, isActive: row.isActive, provider: row.provider } });
    return { data: row };
  }),

  giftCard: (ctx, code) => withTenant(ctx, async (tx) => {
    const card = await tx.giftCard.findFirst({ where: { businessId: ctx.businessId, code } });
    if (!card) throw new NotFoundError('Gift card');
    return { data: card };
  }),
  /** Sells (or gives) a gift card: cash paid for it goes into the open drawer; card and complimentary are recorded. */
  issueGiftCard: (ctx, { code, amountCents, customerId, paidBy = 'CASH' }) => withTenant(ctx, async (tx) => {
    if (await tx.giftCard.findFirst({ where: { businessId: ctx.businessId, code } })) throw new BusinessRuleError('That gift card code already exists.', 'GIFT_CARD_EXISTS');
    const session = paidBy === 'CASH' ? await resolveCashSession(tx, ctx, null, { required: true }) : null;
    const res = await giftCardCredit(tx, ctx, { code, amount: amountCents, refType: `issue:${paidBy.toLowerCase()}`, customerId });
    if (session) await recordCashMovement(tx, ctx, session.id, { type: 'cash_in', amountCents, reason: `Gift card ${code} sold`, refType: 'gift_card', refId: code });
    await writeAudit(tx, ctx, 'giftcard.issued', { entity: 'gift_card', entityId: code, after: { amountCents, paidBy } });
    return { data: res };
  }),
  giftCards: (ctx, { q }) => withTenant(ctx, async (tx) => {
    const rows = await tx.giftCard.findMany({ where: { businessId: ctx.businessId, ...(q ? { code: { contains: q, mode: 'insensitive' } } : {}) }, orderBy: { createdAt: 'desc' }, take: 200 });
    const out = rows.map((c) => ({ ...c, balanceCents: Number(c.balanceCents) }));
    return { data: out, summary: { cards: out.length, outstandingCents: out.reduce((t, c) => t + c.balanceCents, 0) } };
  }),
};
