import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ForbiddenError, NotFoundError } from '../../../shared/errors/index.js';
import { BUSINESS_TYPES } from '../../../shared/config/businessTypes.js';
import { createOrderTx, orderRecords, ordersService } from '../../../core/orders/orders.service.js';
import { requirePermissionOrOverride } from '../../../core/roles-permissions/overrides.service.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { bestHappyHour } from './bar.rules.js';
import { barRepository as repo } from './bar.repository.js';

const ID_CHECK_WINDOW_MS = 10 * 60 * 1000;
export const TAB_OVER_LIMIT = 'food.tab.overlimit';
const OPEN = ['OPEN', 'HELD', 'PARTIALLY_PAID'];

/** Bar-service features of this business's platform (config), or null. */
export function barConfig(ctx) {
  return BUSINESS_TYPES[ctx.businessType]?.barService || null;
}

/** Route guard: bar screens exist only for platforms whose config switches bar service on. */
export function requireBar(feature) {
  return (req, _res, next) => {
    const cfg = barConfig(req.ctx);
    if (!cfg || (feature && !cfg[feature])) return next(new ForbiddenError('Bar service is not part of this business type.', 'FEATURE_OFF'));
    return next();
  };
}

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

/**
 * Order hook (priceLines): happy hour. Each new line of a covered drink gets the happy-hour price of the moment it
 * is ordered (lowest live rule wins) and keeps it: the bill is never repriced back when happy hour ends, and a drink
 * ordered after it ends pays full price even on a tab opened during it. Manager price overrides are left alone.
 */
export async function applyHappyHour(tx, ctx, _order, lines) {
  if (!barConfig(ctx)?.happyHour) return;
  const candidates = lines.filter((l) => l.productId && !l.priceNote);
  if (!candidates.length) return;
  const rules = await repo.happyHours(tx, ctx, { activeOnly: true });
  if (!rules.length) return;
  const now = new Date();
  const catalog = new Map((await repo.productsWithVariants(tx, ctx, [...new Set(candidates.map((l) => l.productId))])).map((p) => [p.id, p]));
  for (const l of candidates) {
    const p = catalog.get(l.productId);
    const listPrice = Number(l.variantId ? p?.variants.find((v) => v.id === l.variantId)?.priceCents : p?.priceCents);
    if (Number(l.unitPriceCents) !== listPrice) continue;
    const best = bestHappyHour(rules, { productId: l.productId, categoryId: l.categoryId, unitPriceCents: listPrice }, now, ctx.timezone || 'UTC');
    if (!best) continue;
    l.regularPriceCents = listPrice;
    l.unitPriceCents = best.priceCents;
    l.priceNote = `Happy hour: ${best.rule.name}`;
  }
}

/**
 * Order hook (afterLinesAdded): tab limit. A tab opened with a limit (e.g. the card pre-authorised for $100) needs a
 * manager (or a role that may go over limits) once a new round takes it past the limit.
 */
export async function enforceTabLimit(tx, ctx, order, lines) {
  const limit = Number(order.meta?.limitCents || 0);
  if (order.orderType !== 'TAB' || !limit || !lines.length) return;
  const adding = lines.reduce((s, l) => s + Math.round(Number(l.quantity) * (Number(l.unitPriceCents) + Number(l.modifiersCents || 0))), 0);
  const after = Number(order.totalCents || 0) + adding;
  if (after > limit) requirePermissionOrOverride(ctx, TAB_OVER_LIMIT, { orderId: order.id, tab: order.meta?.tabName || order.customerName, limitCents: limit, totalCents: after });
}

const tabView = (o, names) => {
  const lines = o.lines || [];
  const rounds = new Set(lines.filter((l) => l.sentAt).map((l) => new Date(l.sentAt).toISOString()));
  const lastRoundAt = lines.reduce((m, l) => (l.sentAt && (!m || l.sentAt > m) ? l.sentAt : m), null);
  return {
    id: o.id, number: o.number, status: o.status, name: o.meta?.tabName || o.customerName || o.holdLabel || o.number, customerId: o.customerId, customerName: o.customerName,
    totalCents: Number(o.totalCents), paidCents: Number(o.paidCents), balanceCents: Number(o.totalCents) - Number(o.paidCents),
    limitCents: Number(o.meta?.limitCents || 0) || null, cardOnFile: o.meta?.cardOnFile || null, preauthCents: Number(o.meta?.preauthCents || 0) || null,
    items: lines.reduce((s, l) => s + Number(l.quantity), 0), rounds: rounds.size, unsent: lines.filter((l) => !l.sentAt).length, happyHourItems: lines.filter((l) => l.priceNote).length,
    openedAt: o.createdAt, lastRoundAt, tableId: o.tableId, serverId: o.serverId, serverName: names.get(o.serverId) || null, holdLabel: o.holdLabel,
  };
};

export const barService = {
  /** Open bar tabs (orders of type TAB), oldest first, with running totals, rounds and limits for the tab rail. */
  tabs: (ctx) => withTenant(ctx, async (tx) => {
    const rows = await repo.openTabs(tx, ctx);
    const names = new Map((await repo.userNames(tx, ctx, [...new Set(rows.map((r) => r.serverId).filter(Boolean))])).map((u) => [u.id, u.name]));
    return { data: rows.map((r) => tabView(r, names)) };
  }),
  /** Open a tab: name on the tab, optional customer, card on file (last 4 only), pre-authorised amount and limit. */
  openTab: (ctx, { name, customerId, cardLast4, preauthCents, limitCents, tableId, lines, sendToKitchen }) => withTenant(ctx, async (tx) => {
    const taken = (await repo.openTabs(tx, ctx)).some((t) => (t.meta?.tabName || '').toLowerCase() === name.toLowerCase());
    if (taken) throw new BusinessRuleError(`A tab called "${name}" is already open. Use another name (add a surname or a colour).`, 'TAB_NAME_TAKEN', { name });
    const limit = limitCents || preauthCents || 0;
    const { order } = await createOrderTx(tx, ctx, {
      orderType: 'TAB', channel: 'pos', customerId, customerName: name, tableId, lines: lines || [], sendToKitchen: !!sendToKitchen, extraChargesCents: 0,
      meta: { tabName: name, cardOnFile: cardLast4 || null, preauthCents: preauthCents || 0, limitCents: limit },
    });
    await writeAudit(tx, ctx, 'bar.tab.opened', { entity: 'order', entityId: order.id, after: { name, limitCents: limit, cardOnFile: !!cardLast4 } });
    return { data: order };
  }),
  /** Change the name, card on file or limit of an open tab (a limit below what the tab already owes needs approval). */
  updateTab: (ctx, id, { name, cardLast4, limitCents }) => withTenant(ctx, async (tx) => {
    const o = await repo.order(tx, ctx, id);
    if (!o || o.orderType !== 'TAB') throw new NotFoundError('Tab');
    if (!OPEN.includes(o.status)) throw new BusinessRuleError('This tab is closed.', 'ORDER_LOCKED');
    const meta = { ...(o.meta || {}) };
    if (name !== undefined) meta.tabName = name;
    if (cardLast4 !== undefined) meta.cardOnFile = cardLast4;
    if (limitCents !== undefined) {
      if (limitCents && limitCents < Number(o.totalCents)) requirePermissionOrOverride(ctx, TAB_OVER_LIMIT, { orderId: id, limitCents, totalCents: Number(o.totalCents) });
      meta.limitCents = limitCents || 0;
    }
    await orderRecords.update(tx, ctx, id, { meta, customerName: name ?? o.customerName, version: { increment: 1 } });
    await writeAudit(tx, ctx, 'bar.tab.updated', { entity: 'order', entityId: id, before: { name: o.meta?.tabName, limitCents: o.meta?.limitCents || 0 }, after: { name: meta.tabName, limitCents: meta.limitCents || 0 } });
    return { data: tabView({ ...o, meta, customerName: name ?? o.customerName }, new Map()) };
  }),
  /**
   * "Same again": repeats the tab's last round (the lines sent together most recently; comps and voids left out)
   * and sends it to the bar. Happy hour, ID checks and the tab limit apply as for any new round.
   */
  anotherRound: async (ctx, id) => {
    const lines = await withTenant(ctx, async (tx) => {
      const o = await repo.order(tx, ctx, id);
      if (!o || o.orderType !== 'TAB') throw new NotFoundError('Tab');
      const sent = o.lines.filter((l) => l.status === 'ACTIVE' && l.sentAt && l.productId && !l.compReason);
      if (!sent.length) throw new BusinessRuleError('Nothing has been sent on this tab yet.', 'NO_ROUND');
      const last = Math.max(...sent.map((l) => new Date(l.sentAt).getTime()));
      return sent.filter((l) => new Date(l.sentAt).getTime() === last).map((l) => ({ productId: l.productId, variantId: l.variantId || undefined, modifierIds: (l.modifiers || []).map((m) => m.id), quantity: Number(l.quantity), notes: l.notes || undefined }));
    });
    return ordersService.addLines(ctx, id, { lines, sendToKitchen: true });
  },
  idCheck: (ctx, { orderId, method, birthYear, passed, note }) => withTenant(ctx, async (tx) => {
    if (orderId && !(await tx.order.findFirst({ where: { id: orderId, businessId: ctx.businessId } }))) throw new NotFoundError('Order');
    return { data: await tx.foodIdCheck.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, orderId: orderId || null, method, birthYear, passed, note, userId: ctx.userId } }) };
  }),
  idChecks: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.foodIdCheck.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'desc' }, take: 200 }) })),
};
