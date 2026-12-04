import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { emitEvent } from '../../shared/events/outbox.js';
import { describePromotion, isPromotionLive } from '../../shared/pricing/promotions.js';
import { writeAudit } from '../audit/audit.service.js';
import { promotionsRepository as repo } from './promotions.repository.js';

const status = (p, now = new Date()) => {
  if (!p.isActive) return 'off';
  if (p.endsAt && new Date(p.endsAt) <= now) return 'ended';
  if (p.startsAt && new Date(p.startsAt) > now) return 'scheduled';
  return 'live';
};
const view = (p) => ({ ...p, status: status(p), label: describePromotion(p) });
const dates = (b) => ({ ...(b.startsAt !== undefined ? { startsAt: b.startsAt ? new Date(b.startsAt) : null } : {}), ...(b.endsAt !== undefined ? { endsAt: b.endsAt ? new Date(b.endsAt) : null } : {}) });

async function checkTargets(tx, ctx, { productIds = [], categoryIds = [] }) {
  if (productIds.length && (await repo.products(tx, ctx, productIds)).length !== new Set(productIds).size) throw new NotFoundError('Product');
  if (categoryIds.length && (await repo.categories(tx, ctx, categoryIds)).length !== new Set(categoryIds).size) throw new NotFoundError('Category');
}

/** Coupon checks shared by the till lookup and order pricing. Returns the coupon or throws with a clear reason. */
export async function usableCoupon(tx, ctx, code, { orderId, now = new Date() } = {}) {
  const c = await repo.couponByCode(tx, ctx, code);
  if (!c || !c.isActive) throw new BusinessRuleError(`Coupon ${String(code).toUpperCase()} is not valid.`, 'COUPON_INVALID');
  if (c.startsAt && new Date(c.startsAt) > now) throw new BusinessRuleError(`Coupon ${c.code} starts on ${new Date(c.startsAt).toLocaleDateString('en-US')}.`, 'COUPON_NOT_STARTED');
  if (c.endsAt && new Date(c.endsAt) <= now) throw new BusinessRuleError(`Coupon ${c.code} has expired.`, 'COUPON_EXPIRED');
  if (c.maxUses && (await repo.couponUses(tx, ctx, c.id, orderId)) >= c.maxUses) throw new BusinessRuleError(`Coupon ${c.code} has been used up.`, 'COUPON_USED_UP');
  return c;
}

/** For order pricing (orders.pricing.js): promotions in force now. Empty when the module is off. */
export async function promotionsForPricing(tx, ctx) {
  if (ctx.modules && !ctx.modules.includes('promotions')) return [];
  return (await repo.current(tx, ctx)).filter((p) => isPromotionLive(p));
}
export const couponById = (tx, ctx, id) => repo.coupon(tx, ctx, id);

export const promotionsService = {
  list: (ctx, { status: want }) => withTenant(ctx, async (tx) => {
    const rows = (await repo.list(tx, ctx)).map(view);
    return { data: want === 'all' ? rows : rows.filter((p) => p.status === want) };
  }),
  /** Promotions the till needs (offline copy too): switched on and not ended. */
  current: (ctx) => withTenant(ctx, async (tx) => ({ data: (ctx.modules && !ctx.modules.includes('promotions')) ? [] : (await repo.current(tx, ctx)).map(view) })),
  create: (ctx, body) => withTenant(ctx, async (tx) => {
    await checkTargets(tx, ctx, body);
    const p = await repo.create(tx, ctx, { ...body, ...dates(body), percentOff: body.percentOff ?? null, priceCents: body.priceCents ?? null, getQty: body.type === 'BOGO' ? body.getQty : 0, buyQty: ['BOGO', 'MIX_MATCH'].includes(body.type) ? body.buyQty : 1 });
    await writeAudit(tx, ctx, 'promotion.created', { entity: 'promotion', entityId: p.id, after: { name: p.name, type: p.type, label: describePromotion(p) } });
    await emitEvent(tx, ctx, 'catalog.promotions.changed', { promotionId: p.id });
    return { data: view(p) };
  }),
  update: (ctx, id, body) => withTenant(ctx, async (tx) => {
    const before = await repo.get(tx, ctx, id);
    if (!before) throw new NotFoundError('Promotion');
    await checkTargets(tx, ctx, body);
    const p = await repo.update(tx, ctx, id, { ...body, ...dates(body) });
    await writeAudit(tx, ctx, 'promotion.updated', { entity: 'promotion', entityId: id, before: { isActive: before.isActive, label: describePromotion(before) }, after: { isActive: p.isActive, label: describePromotion(p) } });
    await emitEvent(tx, ctx, 'catalog.promotions.changed', { promotionId: id });
    return { data: view(p) };
  }),

  coupons: (ctx) => withTenant(ctx, async (tx) => {
    const uses = new Map((await repo.couponUseCounts(tx, ctx)).map((r) => [r.couponId, r._count._all]));
    return { data: (await repo.coupons(tx, ctx)).map((c) => ({ ...c, uses: uses.get(c.id) || 0, status: status(c) })) };
  }),
  createCoupon: (ctx, body) => withTenant(ctx, async (tx) => {
    if (await repo.couponByCode(tx, ctx, body.code)) throw new BusinessRuleError(`Coupon code ${body.code} already exists.`, 'COUPON_EXISTS');
    const c = await repo.createCoupon(tx, ctx, { ...body, ...dates(body), maxUses: body.maxUses ?? null });
    await writeAudit(tx, ctx, 'coupon.created', { entity: 'coupon', entityId: c.id, after: { code: c.code, type: c.type, value: c.value } });
    return { data: { ...c, uses: 0, status: status(c) } };
  }),
  updateCoupon: (ctx, id, body) => withTenant(ctx, async (tx) => {
    if (!(await repo.coupon(tx, ctx, id))) throw new NotFoundError('Coupon');
    const c = await repo.updateCoupon(tx, ctx, id, { ...body, ...dates(body) });
    await writeAudit(tx, ctx, 'coupon.updated', { entity: 'coupon', entityId: id, after: body });
    return { data: { ...c, status: status(c) } };
  }),
  /** Till lookup: is this code usable now, and what does it give? (The order is priced on the server again.) */
  checkCoupon: (ctx, { code, subtotalCents }) => withTenant(ctx, async (tx) => {
    const c = await usableCoupon(tx, ctx, code);
    if (subtotalCents !== undefined && subtotalCents < c.minSpendCents) throw new BusinessRuleError(`Coupon ${c.code} needs a spend of ${(c.minSpendCents / 100).toFixed(2)} or more.`, 'COUPON_MIN_SPEND', { minSpendCents: c.minSpendCents });
    return { data: { id: c.id, code: c.code, name: c.name, type: c.type, value: c.value, minSpendCents: c.minSpendCents } };
  }),
};
