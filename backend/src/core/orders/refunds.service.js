import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { emitEvent, logChange } from '../../shared/events/outbox.js';
import { nextNumber } from '../../shared/utils/numbers.js';
import { writeAudit } from '../audit/audit.service.js';
import { applyStockMovement } from '../inventory/inventory.service.js';
import { postCustomerLedger } from '../customers/customers.service.js';
import { recordCashMovement, resolveCashSession } from '../cash-register/cash.service.js';
import { requirePermissionOrOverride } from '../roles-permissions/overrides.service.js';
import { giftCardCredit, newCreditCode, takePaymentsTx } from '../payments/payments.service.js';
import { ordersRepository as repo } from './orders.repository.js';
import { createOrderTx } from './orders.service.js';
import { resolveStockLines } from './orders.hooks.js';

const REFUNDABLE = ['PAID', 'PARTIALLY_REFUNDED'];
const r3 = (n) => Math.round(n * 1000) / 1000;

/** Works out refund amounts per line (proportional; the last unit takes the remainder so totals reconcile). */
function planRefund(order, input) {
  const active = order.lines.filter((l) => l.status === 'ACTIVE');
  const refundedByLine = new Map();
  for (const r of order.refunds) for (const rl of r.lines) refundedByLine.set(rl.orderLineId, (refundedByLine.get(rl.orderLineId) || { amount: 0, tax: 0 }));
  for (const r of order.refunds) for (const rl of r.lines) { const x = refundedByLine.get(rl.orderLineId); x.amount += rl.amountCents; x.tax += rl.taxCents; }
  const wanted = input.all
    ? active.map((l) => ({ orderLineId: l.id, quantity: r3(Number(l.quantity) - Number(l.refundedQty)) })).filter((x) => x.quantity > 0)
    : input.lines;
  if (!wanted.length) throw new BusinessRuleError('Everything on this bill has already been refunded.', 'NOTHING_TO_REFUND');
  return wanted.map((w) => {
    const line = active.find((l) => l.id === w.orderLineId);
    if (!line) throw new NotFoundError('Order line');
    const qty = Number(line.quantity);
    const remaining = r3(qty - Number(line.refundedQty));
    if (w.quantity > remaining + 1e-9) throw new BusinessRuleError(`Only ${remaining} of ${line.name} can still be returned.`, 'REFUND_QTY_EXCEEDED', { orderLineId: line.id, remaining });
    const prev = refundedByLine.get(line.id) || { amount: 0, tax: 0 };
    const last = Math.abs(w.quantity - remaining) < 1e-9;
    const amount = last ? line.totalCents - prev.amount : Math.round((line.totalCents * w.quantity) / qty);
    const tax = last ? line.taxCents - prev.tax : Math.round((line.taxCents * w.quantity) / qty);
    return { line, quantity: w.quantity, amount, tax };
  });
}

/**
 * Refund (or the return half of an exchange) inside a transaction. Restocks returned goods (not recipe items),
 * pays the money back by method, claws back loyalty, and keeps an append-only refund record.
 */
export async function refundTx(tx, ctx, orderId, input, { kind = 'refund', exchangeOrderId = null } = {}) {
  const { approvedBy } = requirePermissionOrOverride(ctx, 'orders.refund.create', { orderId });
  const order = await repo.getForUpdate(tx, ctx, orderId);
  if (!REFUNDABLE.includes(order.status)) throw new BusinessRuleError('Only paid bills can be refunded.', 'NOT_REFUNDABLE', { status: order.status });
  const plan = planRefund(order, input);
  const refundable = order.paidCents - order.refundedCents;
  const fullyRefunded = plan.every((p) => Math.abs(Number(p.line.refundedQty) + p.quantity - Number(p.line.quantity)) < 1e-9)
    && order.lines.filter((l) => l.status === 'ACTIVE').every((l) => plan.some((p) => p.line.id === l.id) || Number(l.refundedQty) >= Number(l.quantity));
  let amount = plan.reduce((s, p) => s + p.amount, 0);
  const tax = plan.reduce((s, p) => s + p.tax, 0);
  // Order-level charges (service charge, extra charges, rounding) go back when the whole bill is returned.
  if (fullyRefunded) amount = refundable;
  amount = Math.min(amount, refundable);
  if (amount <= 0) throw new BusinessRuleError('Nothing left to refund on this bill.', 'NOTHING_TO_REFUND');

  let method = input.method;
  if (method === 'ORIGINAL') {
    const captured = order.payments.filter((p) => p.status === 'captured').sort((a, b) => b.amountCents - a.amountCents);
    method = captured[0]?.method === 'GIFT_CARD' ? 'STORE_CREDIT' : (captured[0]?.method || 'CASH');
  }
  if (kind === 'exchange') method = 'EXCHANGE';
  let session = null; let creditCode = null;
  if (method === 'CASH') {
    session = await resolveCashSession(tx, ctx, order.registerId, { required: ctx.settings?.requireCashSession !== false });
  } else session = await resolveCashSession(tx, ctx, order.registerId);
  const number = await nextNumber(tx, ctx.businessId, 'refund', 'RF');
  const refund = await repo.createRefund(tx, ctx, {
    number, orderId, kind, method, amountCents: amount, taxCents: tax, reason: input.reason, restock: input.restock, exchangeOrderId,
    cashSessionId: session?.id ?? null, createdById: ctx.userId, approvedById: approvedBy,
    lines: { create: plan.map((p) => ({ accountId: ctx.accountId, businessId: ctx.businessId, orderLineId: p.line.id, productId: p.line.productId, quantity: p.quantity, amountCents: p.amount, taxCents: p.tax })) },
  });
  for (const p of plan) {
    await repo.updateLine(tx, ctx, p.line.id, { refundedQty: r3(Number(p.line.refundedQty) + p.quantity) });
    if (input.restock && p.line.productId && !(await resolveStockLines(tx, ctx, p.line))) {
      await applyStockMovement(tx, ctx, { productId: p.line.productId, variantKey: p.line.variantId || '', quantity: p.quantity, type: 'return', reason: `${number} ${input.reason}`, refType: 'refund', refId: refund.id });
    }
  }
  // Money back
  if (method === 'CASH' && session) await recordCashMovement(tx, ctx, session.id, { type: 'refund', amountCents: amount, reason: number, refType: 'refund', refId: refund.id });
  if (method === 'HOUSE_ACCOUNT') {
    if (!order.customerId) throw new BusinessRuleError('This bill has no customer account.', 'CUSTOMER_REQUIRED');
    await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'house', type: 'refund', amount: -amount, refType: 'refund', refId: refund.id });
  }
  if (method === 'STORE_CREDIT' || method === 'GIFT_CARD') {
    creditCode = input.giftCardCode || newCreditCode();
    await giftCardCredit(tx, ctx, { code: creditCode, amount, refType: 'refund', refId: refund.id, customerId: order.customerId });
  }
  // Loyalty clawback (proportional to the refunded share, never below zero)
  const earned = Number(order.meta?.loyaltyEarned || 0);
  if (earned && order.customerId && order.totalCents > 0) {
    const cust = await repo.customer(tx, ctx, order.customerId);
    const claw = Math.min(Math.floor((earned * amount) / order.totalCents), Number(cust.loyaltyPoints));
    if (claw > 0) await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'loyalty', type: 'clawback', amount: -claw, refType: 'refund', refId: refund.id });
  }
  if (order.customerId) await tx.customer.update({ where: { id: order.customerId }, data: { totalSpentCents: { decrement: amount } } });
  const refundedCents = order.refundedCents + amount;
  await repo.update(tx, ctx, orderId, { refundedCents, status: fullyRefunded || refundedCents >= order.paidCents ? 'REFUNDED' : 'PARTIALLY_REFUNDED', version: { increment: 1 } });
  await writeAudit(tx, ctx, `order.${kind}`, { entity: 'order', entityId: orderId, after: { number, amountCents: amount, method, lines: plan.map((p) => ({ name: p.line.name, quantity: p.quantity })) }, meta: { reason: input.reason, approvedBy } });
  await emitEvent(tx, ctx, 'order.refunded', { orderId, refundId: refund.id, amountCents: amount });
  await logChange(tx, ctx, 'order', orderId, 'update', { refundedCents });
  return { refund, creditCode, amountCents: amount };
}

export const refundsService = {
  refund: (ctx, orderId, input) => withTenant(ctx, async (tx) => {
    const res = await refundTx(tx, ctx, orderId, input);
    return { data: { ...res, order: await repo.get(tx, ctx, orderId) } };
  }),

  /** Exchange: return items, start a new bill with the replacements and apply the return value as credit. */
  exchange: (ctx, orderId, input) => withTenant(ctx, async (tx) => {
    const original = await repo.get(tx, ctx, orderId);
    if (!original) throw new NotFoundError('Order');
    const { order: newOrder } = await createOrderTx(tx, ctx, { orderType: 'COUNTER', channel: 'pos', registerId: input.registerId ?? original.registerId, customerId: original.customerId, lines: input.newLines, extraChargesCents: 0, meta: { exchangeOf: original.number } });
    const { refund, amountCents } = await refundTx(tx, ctx, orderId, { lines: input.returnLines, reason: input.reason, restock: input.restock, method: 'ORIGINAL' }, { kind: 'exchange', exchangeOrderId: newOrder.id });
    const credit = Math.min(amountCents, newOrder.totalCents);
    let result = { order: newOrder, dueCents: newOrder.totalCents };
    if (credit > 0) {
      result = await takePaymentsTx(tx, ctx, newOrder.id, [{ method: 'EXCHANGE', amountCents: credit, reference: refund.number }]);
    }
    let payoutCents = 0; let creditCode = null;
    if (amountCents > newOrder.totalCents) {
      payoutCents = amountCents - newOrder.totalCents;
      if (input.differenceMethod === 'CASH') {
        const s = await resolveCashSession(tx, ctx, input.registerId ?? original.registerId, { required: ctx.settings?.requireCashSession !== false });
        if (s) await recordCashMovement(tx, ctx, s.id, { type: 'refund', amountCents: payoutCents, reason: `${refund.number} exchange difference`, refType: 'refund', refId: refund.id });
      } else if (input.differenceMethod === 'STORE_CREDIT') {
        creditCode = newCreditCode();
        await giftCardCredit(tx, ctx, { code: creditCode, amount: payoutCents, refType: 'refund', refId: refund.id, customerId: original.customerId });
      }
    }
    return { data: { refund, returnValueCents: amountCents, newOrder: result.order, balanceDueCents: result.dueCents, payoutCents, payoutMethod: payoutCents ? input.differenceMethod : null, creditCode } };
  }),
};
