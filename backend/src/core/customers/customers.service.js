import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { logChange } from '../../shared/events/outbox.js';
import { writeAudit } from '../audit/audit.service.js';
import { customersRepository as repo } from './customers.repository.js';

const LEDGER_COLUMN = { loyalty: 'loyaltyPoints', house: 'houseBalanceCents', stamps: 'stampCount' };
const LEDGER_RAW = { loyalty: 'loyalty_points', house: 'house_balance_cents', stamps: 'stamp_count' };

/**
 * Public API: post to a customer ledger (append-only) and update the running balance.
 * house: +charge (customer owes more) / −payment · loyalty: +earn / −redeem · stamps (stamp card): +earn / −redeem.
 */
export async function postCustomerLedger(tx, ctx, { customerId, ledger, type, amount, refType, refId, note, enforceCreditLimit = false }) {
  const rows = await repo.lock(tx, ctx, customerId);
  if (!rows.length) throw new NotFoundError('Customer');
  const row = rows[0];
  if (!LEDGER_COLUMN[ledger]) throw new BusinessRuleError(`Unknown ledger ${ledger}.`, 'LEDGER_UNKNOWN');
  const current = Number(row[LEDGER_RAW[ledger]]);
  const next = current + Math.round(amount);
  if (ledger === 'loyalty' && next < 0) throw new BusinessRuleError('Not enough loyalty points.', 'LOYALTY_INSUFFICIENT');
  if (ledger === 'stamps' && next < 0) throw new BusinessRuleError('Not enough stamps for a free drink yet.', 'STAMPS_INSUFFICIENT', { stamps: current });
  if (ledger === 'house' && enforceCreditLimit && amount > 0 && Number(row.credit_limit_cents) > 0 && next > Number(row.credit_limit_cents)) {
    throw new BusinessRuleError('This would exceed the customer credit limit.', 'CREDIT_LIMIT', { limitCents: Number(row.credit_limit_cents), balanceCents: current });
  }
  await tx.customer.update({ where: { id: customerId }, data: { [LEDGER_COLUMN[ledger]]: next } });
  return tx.customerLedger.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, customerId, ledger, type, amount: Math.round(amount), balanceAfter: next, refType, refId: refId ? String(refId) : null, note, userId: ctx.userId } });
}

/** Public API: record a completed visit (spend + visit count). */
export async function recordCustomerVisit(tx, ctx, customerId, spentCents) {
  await tx.customer.update({ where: { id: customerId }, data: { totalSpentCents: { increment: spentCents }, visits: { increment: 1 }, lastVisitAt: new Date() } });
}

/** Public API: create (no id) or update a customer inside an open transaction (e.g. a contractor's trade account). */
export async function saveCustomerTx(tx, ctx, id, input) {
  const c = id ? await repo.update(tx, ctx, id, input) : await repo.create(tx, ctx, input);
  await logChange(tx, ctx, 'customer', c.id, id ? 'update' : 'insert', c);
  return c;
}

export const customersService = {
  list: (ctx, { tag, ...q }) => withTenant(ctx, (tx) => repo.list(tx, ctx, { ...q, filters: tag ? { tags: { has: tag } } : {} })),
  lookup: (ctx, phone) => withTenant(ctx, async (tx) => ({ data: await repo.byPhone(tx, ctx, phone) })),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const c = await repo.findById(tx, ctx, id, { include: { notes: { orderBy: { createdAt: 'desc' }, take: 50 } } });
    if (!c) throw new NotFoundError('Customer');
    return { data: { ...c, orders: await repo.orders(tx, ctx, id), ledger: await repo.ledger(tx, ctx, id) } };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    const c = await repo.create(tx, ctx, { ...input, birthday: input.birthday ? new Date(input.birthday) : null });
    await logChange(tx, ctx, 'customer', c.id, 'insert', c);
    return { data: c };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const c = await repo.update(tx, ctx, id, { ...input, ...(input.birthday !== undefined ? { birthday: input.birthday ? new Date(input.birthday) : null } : {}) });
    await logChange(tx, ctx, 'customer', id, 'update', c);
    return { data: c };
  }),
  remove: (ctx, id) => withTenant(ctx, async (tx) => {
    await repo.remove(tx, ctx, id);
    await writeAudit(tx, ctx, 'customer.deleted', { entity: 'customer', entityId: id });
    return { data: { id } };
  }),
};
