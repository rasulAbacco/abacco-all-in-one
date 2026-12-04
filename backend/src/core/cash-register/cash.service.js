import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { emitEvent } from '../../shared/events/outbox.js';
import { nextNumber } from '../../shared/utils/numbers.js';
import { writeAudit } from '../audit/audit.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { cashRepository as repo } from './cash.repository.js';

/** Signed effect of each movement type on the drawer. */
const SIGN = { sale: 1, refund: -1, cash_in: 1, cash_out: -1, drop: -1, payout: -1, no_sale: 0, tip_out: -1 };
const OVER_SHORT_ALERT_CENTS = 500;

/**
 * Public API: the cash session a cash payment/refund belongs to.
 * Register given → its open session; else the cashier's own open session; else the only open session.
 */
export async function resolveCashSession(tx, ctx, registerId, { required = false } = {}) {
  let s = null;
  if (registerId) s = await repo.openSessionFor(tx, ctx, registerId);
  if (!s && ctx.userId) s = await repo.openSessionByUser(tx, ctx, ctx.userId);
  if (!s) { const any = await repo.anyOpenSession(tx, ctx); if (any.length === 1) [s] = any; }
  if (!s && required) throw new BusinessRuleError('Open the register (start a cash session) before taking cash.', 'REGISTER_CLOSED');
  return s;
}

/** Public API: append a drawer movement (sale / refund / cash_in / cash_out / drop / payout / no_sale). */
export async function recordCashMovement(tx, ctx, sessionId, { type, amountCents, reason, refType, refId }) {
  return repo.createMovement(tx, ctx, { sessionId, type, amountCents: Math.abs(amountCents) * (SIGN[type] ?? 0) || 0, reason, refType, refId: refId ? String(refId) : null });
}

async function summarize(tx, ctx, session) {
  const movements = await repo.movements(tx, ctx, session.id);
  const byType = {};
  for (const m of movements) byType[m.type] = (byType[m.type] || 0) + Number(m.amountCents);
  const payments = await repo.sessionPayments(tx, ctx, session.id);
  const refunds = await repo.sessionRefunds(tx, ctx, session.id);
  const orders = await repo.sessionOrders(tx, ctx, session.id);
  const expected = Number(session.openingFloatCents) + movements.reduce((s, m) => s + Number(m.amountCents), 0);
  return {
    openingFloatCents: Number(session.openingFloatCents), expectedCashCents: expected,
    cashSalesCents: byType.sale || 0, cashRefundsCents: -(byType.refund || 0), cashInCents: byType.cash_in || 0, cashOutCents: -(byType.cash_out || 0) - (byType.payout || 0), dropsCents: -(byType.drop || 0),
    noSaleCount: movements.filter((m) => m.type === 'no_sale').length,
    paymentsByMethod: payments.map((p) => ({ method: p.method, count: p._count, amountCents: Number(p._sum.amountCents || 0), tipCents: Number(p._sum.tipCents || 0) })),
    refundsByMethod: refunds.map((r) => ({ method: r.method, count: r._count, amountCents: Number(r._sum.amountCents || 0) })),
    orders: { count: orders._count, totalCents: Number(orders._sum.totalCents || 0), taxCents: Number(orders._sum.taxCents || 0), discountCents: Number(orders._sum.lineDiscountCents || 0) + Number(orders._sum.billDiscountCents || 0) },
    voids: await repo.sessionVoids(tx, ctx, session.id),
  };
}

export const cashService = {
  registers: (ctx) => withTenant(ctx, async (tx) => ({ data: (await repo.registers(tx, ctx)).map(({ sessions, ...r }) => ({ ...r, openSession: sessions[0] || null })) })),
  createRegister: (ctx, input) => withTenant(ctx, async (tx) => {
    const r = await repo.createRegister(tx, ctx, input);
    await writeAudit(tx, ctx, 'cash.register.created', { entity: 'register', entityId: r.id, after: input });
    return { data: r };
  }),
  updateRegister: (ctx, id, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.register(tx, ctx, id))) throw new NotFoundError('Register');
    return { data: await repo.updateRegister(tx, ctx, id, input) };
  }),
  sessions: (ctx, q) => withTenant(ctx, async (tx) => ({ data: await repo.sessions(tx, ctx, q) })),
  current: (ctx, registerId) => withTenant(ctx, async (tx) => {
    const s = await resolveCashSession(tx, ctx, registerId);
    return { data: s ? { ...s, summary: await summarize(tx, ctx, s) } : null };
  }),
  open: (ctx, { registerId, openingFloatCents, note }) => withTenant(ctx, async (tx) => {
    const reg = await repo.register(tx, ctx, registerId);
    if (!reg || !reg.isActive) throw new NotFoundError('Register');
    await tx.$queryRaw`SELECT id FROM core.registers WHERE id = ${registerId}::uuid FOR UPDATE`;
    if (await repo.openSessionFor(tx, ctx, registerId)) throw new ConflictError(`${reg.name} already has an open session.`, 'SESSION_ALREADY_OPEN');
    const number = await nextNumber(tx, ctx.businessId, 'cash_session', 'CS');
    const s = await repo.createSession(tx, ctx, { registerId, number, openedById: ctx.userId, openingFloatCents, expectedCashCents: openingFloatCents, note });
    await writeAudit(tx, ctx, 'cash.session.opened', { entity: 'cash_session', entityId: s.id, after: { registerId, openingFloatCents } });
    await emitEvent(tx, ctx, 'cash.session.opened', { sessionId: s.id, registerId });
    return { data: s };
  }),
  movement: (ctx, id, input) => withTenant(ctx, async (tx) => {
    await repo.lockSession(tx, ctx, id);
    const s = await repo.session(tx, ctx, id);
    if (!s) throw new NotFoundError('Cash session');
    if (s.status !== 'open') throw new BusinessRuleError('This session is closed.', 'SESSION_CLOSED');
    if (input.type !== 'no_sale' && !input.amountCents) throw new BusinessRuleError('Enter an amount.', 'AMOUNT_REQUIRED');
    if (['cash_out', 'drop', 'payout'].includes(input.type)) {
      const sum = await summarize(tx, ctx, s);
      if (input.amountCents > sum.expectedCashCents) throw new BusinessRuleError('Not enough cash in the drawer.', 'DRAWER_INSUFFICIENT', { expectedCashCents: sum.expectedCashCents });
    }
    const m = await recordCashMovement(tx, ctx, id, input);
    await writeAudit(tx, ctx, `cash.${input.type}`, { entity: 'cash_session', entityId: id, after: { amountCents: input.amountCents, reason: input.reason } });
    return { data: m };
  }),
  report: (ctx, id) => withTenant(ctx, async (tx) => {
    const s = await repo.session(tx, ctx, id);
    if (!s) throw new NotFoundError('Cash session');
    return { data: { session: s, summary: s.status === 'closed' ? s.totals : await summarize(tx, ctx, s) } };
  }),
  close: (ctx, id, { countedCashCents, denominations, note }) => withTenant(ctx, async (tx) => {
    await repo.lockSession(tx, ctx, id);
    const s = await repo.session(tx, ctx, id);
    if (!s) throw new NotFoundError('Cash session');
    if (s.status !== 'open') throw new BusinessRuleError('This session is already closed.', 'SESSION_CLOSED');
    const open = await tx.order.count({ where: { businessId: ctx.businessId, cashSessionId: id, status: 'PARTIALLY_PAID' } });
    if (open) throw new BusinessRuleError(`${open} partially paid bill(s) must be settled before closing.`, 'SESSION_HAS_OPEN_BILLS');
    const summary = await summarize(tx, ctx, s);
    if (denominations) {
      const sum = Object.entries(denominations).reduce((t, [cents, count]) => t + Number(cents) * Number(count), 0);
      if (sum !== countedCashCents) throw new BusinessRuleError('Denomination count does not match the counted total.', 'DENOMINATION_MISMATCH', { sum });
    }
    const overShort = countedCashCents - summary.expectedCashCents;
    const closed = await repo.updateSession(tx, ctx, id, { status: 'closed', closedById: ctx.userId, closedAt: new Date(), expectedCashCents: summary.expectedCashCents, countedCashCents, overShortCents: overShort, totals: { ...summary, countedCashCents, overShortCents: overShort }, denominations, note: note ?? s.note });
    await writeAudit(tx, ctx, 'cash.session.closed', { entity: 'cash_session', entityId: id, after: { expected: summary.expectedCashCents, counted: countedCashCents, overShort } });
    await emitEvent(tx, ctx, 'cash.session.closed', { sessionId: id, overShortCents: overShort });
    if (Math.abs(overShort) >= OVER_SHORT_ALERT_CENTS) {
      await notificationsService.notify(tx, ctx, { type: 'cash.over_short', title: `Register ${overShort < 0 ? 'short' : 'over'} on ${s.register.name}`, body: `Session ${s.number}: ${(overShort / 100).toFixed(2)}`, data: { sessionId: id } });
    }
    return { data: closed };
  }),
};
