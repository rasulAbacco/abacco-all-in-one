import { withSystem } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { computePlanState } from '../../core/subscriptions/entitlements.js';
import { invalidateTenantContext } from '../../core/businesses/tenantContext.service.js';
import { nextPlatformInvoiceNumber } from '../../core/subscriptions/platformInvoiceNumber.js';
import { cursorArgs, paginate } from '../../shared/utils/pagination.js';
import { platformAudit } from '../shared/platformAudit.js';

const DAY = 86400000;
const addMonths = (d, n) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + n); return x; };

async function event(tx, req, sub, type, toStatus, details = {}) {
  await tx.subscriptionEvent.create({ data: { subscriptionId: sub.id, type, fromStatus: sub.status, toStatus, details, actorType: req.actorType || 'platform', actorId: req.admin?.id ?? null } });
}

const nextInvoiceNumber = nextPlatformInvoiceNumber;

/** Subscriptions, manual payments (platform invoices) and coupons. */
export const billingService = {
  subscriptions: ({ limit, cursor, status, planId, expiringDays }) => withSystem(async (tx) => {
    const where = { ...(status ? { status } : {}), ...(planId ? { planId } : {}), ...(expiringDays ? { currentPeriodEnd: { lte: new Date(Date.now() + expiringDays * DAY) } } : {}) };
    const rows = await tx.subscription.findMany({ where, orderBy: [{ currentPeriodEnd: 'asc' }, { id: 'asc' }], include: { plan: { select: { key: true, name: true } } }, ...cursorArgs({ limit, cursor }) });
    const page = paginate(rows, limit);
    const biz = await tx.business.findMany({ where: { id: { in: page.data.map((s) => s.businessId) } }, select: { id: true, name: true, type: true, accountId: true } });
    return { ...page, data: page.data.map((s) => ({ ...s, business: biz.find((b) => b.id === s.businessId), planState: computePlanState(s) })) };
  }),
  get: (id) => withSystem(async (tx) => {
    const s = await tx.subscription.findUnique({ where: { id }, include: { plan: true, events: { orderBy: { createdAt: 'desc' }, take: 50 } } });
    if (!s) throw new NotFoundError('Subscription');
    return { data: { ...s, planState: computePlanState(s), invoices: await tx.platformInvoice.findMany({ where: { subscriptionId: id }, orderBy: { createdAt: 'desc' } }) } };
  }),
  /** Change plan (upgrade/downgrade). Engine and business-type restrictions are enforced. */
  changePlan: (req, id, { planKey, interval, priceCents }) => withSystem(async (tx) => {
    const s = await tx.subscription.findUnique({ where: { id }, include: { plan: true } });
    if (!s) throw new NotFoundError('Subscription');
    const plan = await tx.plan.findUnique({ where: { key: planKey } });
    if (!plan || plan.isArchived) throw new NotFoundError('Plan');
    const b = await tx.business.findUnique({ where: { id: s.businessId } });
    if (plan.engines.length && !plan.engines.includes(b.engine)) throw new BusinessRuleError(`${plan.name} is not available for ${b.engine} businesses.`, 'PLAN_ENGINE_MISMATCH');
    if (plan.businessTypes.length && !plan.businessTypes.includes(b.type)) throw new BusinessRuleError(`${plan.name} is not available for this business type.`, 'PLAN_TYPE_MISMATCH');
    const iv = interval || s.interval;
    const price = priceCents ?? (iv === 'YEARLY' ? plan.yearlyPriceCents : plan.monthlyPriceCents);
    const toStatus = plan.isTrial ? 'TRIAL' : (s.status === 'TRIAL' ? 'TRIAL' : s.status);
    const out = await tx.subscription.update({ where: { id }, data: { planId: plan.id, interval: iv, priceCents: price, status: toStatus } });
    await event(tx, req, s, 'plan_changed', toStatus, { from: s.plan.key, to: plan.key, priceCents: price });
    await platformAudit(tx, req, 'subscription.plan_changed', { targetType: 'subscription', targetId: id, accountId: s.accountId, details: { from: s.plan.key, to: plan.key } });
    invalidateTenantContext();
    return { data: out };
  }),
  /** Extend the trial or the current period by N days (goodwill / sales). */
  extend: (req, id, { days, reason }) => withSystem(async (tx) => {
    const s = await tx.subscription.findUnique({ where: { id } });
    if (!s) throw new NotFoundError('Subscription');
    const base = Math.max(Date.now(), new Date(s.status === 'TRIAL' && s.trialEndsAt ? s.trialEndsAt : s.currentPeriodEnd).getTime());
    const end = new Date(base + days * DAY);
    const toStatus = ['GRACE', 'LIMITED', 'SUSPENDED'].includes(s.status) ? 'ACTIVE' : s.status;
    const out = await tx.subscription.update({ where: { id }, data: { currentPeriodEnd: end, ...(s.status === 'TRIAL' ? { trialEndsAt: end } : {}), status: toStatus } });
    await event(tx, req, s, 'extended', toStatus, { days, reason, until: end });
    await platformAudit(tx, req, 'subscription.extended', { targetType: 'subscription', targetId: id, accountId: s.accountId, details: { days, reason } });
    invalidateTenantContext();
    return { data: out };
  }),
  /** Record a manual payment: issues a platform invoice and renews the period (ACTIVE). */
  recordPayment: (req, id, { amountCents, method, reference, months, couponCode }) => withSystem(async (tx) => {
    const s = await tx.subscription.findUnique({ where: { id }, include: { plan: true } });
    if (!s) throw new NotFoundError('Subscription');
    if (s.plan.isTrial) throw new BusinessRuleError('Move the business to a paid plan first.', 'TRIAL_PLAN');
    let amount = amountCents;
    if (couponCode) {
      const c = await tx.coupon.findUnique({ where: { code: couponCode } });
      if (!c || !c.isActive || (c.validUntil && c.validUntil < new Date()) || (c.maxRedemptions && c.redeemed >= c.maxRedemptions)) throw new BusinessRuleError('Coupon is not valid.', 'COUPON_INVALID');
      amount = Math.max(0, c.percentOff ? Math.round(amount * (1 - c.percentOff / 100)) : amount - Number(c.amountOffCents || 0));
      await tx.coupon.update({ where: { id: c.id }, data: { redeemed: { increment: 1 } } });
    }
    const start = new Date(Math.max(Date.now(), new Date(s.currentPeriodEnd).getTime()));
    const n = months || (s.interval === 'YEARLY' ? 12 : 1);
    const end = addMonths(start, n);
    const inv = await tx.platformInvoice.create({ data: { number: await nextInvoiceNumber(tx), accountId: s.accountId, subscriptionId: id, amountCents: amount, currency: s.currency, status: 'paid', method, externalRef: reference, periodStart: start, periodEnd: end, paidAt: new Date() } });
    const out = await tx.subscription.update({ where: { id }, data: { status: 'ACTIVE', currentPeriodEnd: end, trialEndsAt: null } });
    await event(tx, req, s, 'renewed', 'ACTIVE', { invoice: inv.number, amountCents: amount, months: n });
    await platformAudit(tx, req, 'subscription.payment_recorded', { targetType: 'subscription', targetId: id, accountId: s.accountId, details: { invoice: inv.number, amountCents: amount, method } });
    invalidateTenantContext();
    return { data: { subscription: out, invoice: inv } };
  }),
  setStatus: (req, id, { status, reason, limitedMode }) => withSystem(async (tx) => {
    const s = await tx.subscription.findUnique({ where: { id } });
    if (!s) throw new NotFoundError('Subscription');
    const out = await tx.subscription.update({ where: { id }, data: { status, ...(limitedMode ? { limitedMode } : {}), ...(status === 'CANCELLED' ? { cancelledAt: new Date() } : {}) } });
    await event(tx, req, s, 'status_set', status, { reason });
    await platformAudit(tx, req, 'subscription.status_set', { targetType: 'subscription', targetId: id, accountId: s.accountId, details: { from: s.status, to: status, reason } });
    invalidateTenantContext();
    return { data: out };
  }),
  setOverrides: (req, id, { moduleOverrides, limitOverrides, addons }) => withSystem(async (tx) => {
    const s = await tx.subscription.findUnique({ where: { id } });
    if (!s) throw new NotFoundError('Subscription');
    const out = await tx.subscription.update({ where: { id }, data: { ...(moduleOverrides ? { moduleOverrides } : {}), ...(limitOverrides ? { limitOverrides } : {}), ...(addons ? { addons } : {}) } });
    await platformAudit(tx, req, 'subscription.overrides_set', { targetType: 'subscription', targetId: id, accountId: s.accountId, details: { moduleOverrides, limitOverrides, addons } });
    invalidateTenantContext();
    return { data: out };
  }),
  invoices: ({ limit, cursor, accountId }) => withSystem(async (tx) => paginate(await tx.platformInvoice.findMany({ where: accountId ? { accountId } : {}, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }) }), limit)),
  coupons: () => withSystem(async (tx) => ({ data: await tx.coupon.findMany({ orderBy: { createdAt: 'desc' } }) })),
  createCoupon: (req, input) => withSystem(async (tx) => {
    if (await tx.coupon.findUnique({ where: { code: input.code } })) throw new BusinessRuleError('Coupon code exists.', 'COUPON_EXISTS');
    const c = await tx.coupon.create({ data: { ...input, validUntil: input.validUntil ? new Date(input.validUntil) : null } });
    await platformAudit(tx, req, 'coupon.created', { targetType: 'coupon', targetId: c.id, details: { code: c.code } });
    return { data: c };
  }),
  updateCoupon: (req, id, input) => withSystem(async (tx) => {
    if (!(await tx.coupon.findUnique({ where: { id } }))) throw new NotFoundError('Coupon');
    const c = await tx.coupon.update({ where: { id }, data: input });
    await platformAudit(tx, req, 'coupon.updated', { targetType: 'coupon', targetId: id, details: input });
    return { data: c };
  }),
};
