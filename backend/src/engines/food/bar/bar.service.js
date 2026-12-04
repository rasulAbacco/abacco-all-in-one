import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { createOrderTx } from '../../../core/orders/orders.service.js';

const ID_CHECK_WINDOW_MS = 10 * 60 * 1000;

/**
 * Order hook (afterLinesAdded): age-restricted items need a passed ID check for the bill
 * (or one recorded by the same staff member in the last 10 minutes, which is then linked to the bill).
 */
export async function enforceAgeCheck(tx, ctx, order, lines) {
  if (!ctx.modules?.includes('ageCheck')) return;
  const restricted = lines.filter((l) => l.meta?.ageRestricted);
  if (!restricted.length) return;
  const minAge = Math.max(...restricted.map((l) => l.meta.ageRestricted));
  let check = await tx.foodIdCheck.findFirst({ where: { businessId: ctx.businessId, orderId: order.id, passed: true }, orderBy: { createdAt: 'desc' } });
  if (!check) {
    check = await tx.foodIdCheck.findFirst({ where: { businessId: ctx.businessId, orderId: null, userId: ctx.userId, passed: true, createdAt: { gte: new Date(Date.now() - ID_CHECK_WINDOW_MS) } }, orderBy: { createdAt: 'desc' } });
    if (check) await tx.foodIdCheck.update({ where: { id: check.id }, data: { orderId: order.id } });
  }
  const age = check?.birthYear ? new Date().getFullYear() - check.birthYear : null;
  if (!check || (age !== null && age < minAge)) throw new BusinessRuleError(`Check ID: ${restricted[0].name} needs age ${minAge}+.`, 'ID_CHECK_REQUIRED', { minAge, orderId: order.id });
}

export const barService = {
  /** Open bar tabs (orders of type TAB). */
  tabs: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.order.findMany({ where: { businessId: ctx.businessId, orderType: 'TAB', status: { in: ['OPEN', 'HELD', 'PARTIALLY_PAID'] } }, orderBy: { createdAt: 'asc' }, select: { id: true, number: true, holdLabel: true, customerName: true, totalCents: true, paidCents: true, createdAt: true, meta: true } }) })),
  openTab: (ctx, { name, customerId, cardLast4, preauthCents }) => withTenant(ctx, async (tx) => {
    const { order } = await createOrderTx(tx, ctx, { orderType: 'TAB', channel: 'pos', customerId, customerName: name, lines: [], extraChargesCents: 0, meta: { tabName: name, cardOnFile: cardLast4 || null, preauthCents: preauthCents || 0 } });
    return { data: order };
  }),
  idCheck: (ctx, { orderId, method, birthYear, passed, note }) => withTenant(ctx, async (tx) => {
    if (orderId && !(await tx.order.findFirst({ where: { id: orderId, businessId: ctx.businessId } }))) throw new NotFoundError('Order');
    return { data: await tx.foodIdCheck.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, orderId: orderId || null, method, birthYear, passed, note, userId: ctx.userId } }) };
  }),
  idChecks: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.foodIdCheck.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'desc' }, take: 200 }) })),
};
