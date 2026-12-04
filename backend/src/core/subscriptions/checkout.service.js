import { env } from '../../shared/config/env.js';
import { mainDb } from '../../shared/db/mainClient.js';
import { withSystem, withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, ForbiddenError, NotFoundError } from '../../shared/errors/index.js';
import { logger } from '../../shared/logger/index.js';
import { stripeBilling } from '../../integrations/payments/paymentAdapter.js';
import { writeAudit } from '../audit/audit.service.js';
import { invalidateTenantContext } from '../businesses/tenantContext.service.js';
import { computePlanState, planFitsBusiness } from './entitlements.js';
import { nextPlatformInvoiceNumber } from './platformInvoiceNumber.js';
import { subscriptionsRepository as repo } from './subscriptions.repository.js';

const addMonths = (d, n) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + n); return x; };
const priceFor = (plan, interval) => Number(interval === 'YEARLY' ? plan.yearlyPriceCents : plan.monthlyPriceCents);
const idOf = (v) => (typeof v === 'string' ? v : v?.id ?? null);

/** Public, paid plans an owner may buy for this business (engine and business-type rules from plan config). */
export function sellablePlans(plans, business) {
  return plans
    .filter((p) => !p.isTrial && p.visibility === 'public' && planFitsBusiness(p, business) && Number(p.monthlyPriceCents) > 0)
    .map((p) => ({
      key: p.key, name: p.name, description: p.description, currency: p.currency,
      monthlyPriceCents: Number(p.monthlyPriceCents), yearlyPriceCents: Number(p.yearlyPriceCents),
      modules: p.modules, maxUsers: p.maxUsers, maxBranches: p.maxBranches, maxDevices: p.maxDevices,
    }));
}

export function paymentsInfo() {
  return { stripe: stripeBilling.isConfigured(), mode: stripeBilling.mode() };
}

/**
 * Applies a paid Stripe Checkout Session to the Abacco subscription: paid plan, ACTIVE, new period, platform
 * invoice. Idempotent (keyed by the Stripe invoice / session id under a per-subscription lock), so the owner's
 * return page and the Stripe webhook can both call it safely. Plan, business and account come from the session
 * metadata that Abacco itself set; callers must only pass sessions read from Stripe or from a verified webhook.
 */
export async function activateFromCheckoutSession(session, actor = {}) {
  const meta = session?.metadata || {};
  const businessId = meta.abacco_business_id;
  if (!businessId || !meta.abacco_plan_key) throw new BusinessRuleError('Checkout session is missing Abacco metadata.', 'CHECKOUT_METADATA');
  if (session.status !== 'complete' || !['paid', 'no_payment_required'].includes(session.payment_status)) {
    throw new BusinessRuleError('This checkout has not been paid yet.', 'CHECKOUT_NOT_PAID');
  }
  const interval = meta.abacco_interval === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
  const invoiceRef = idOf(session.invoice) || session.id;

  const result = await withSystem(async (tx) => {
    const sub = await repo.findByBusiness(tx, businessId);
    if (!sub || sub.accountId !== meta.abacco_account_id) throw new NotFoundError('Subscription');
    await repo.lock(tx, sub.id);
    const existing = await repo.invoiceByRefs(tx, sub.id, [invoiceRef, session.id]);
    if (existing) return { subscription: await repo.findByBusiness(tx, businessId), invoice: existing, alreadyApplied: true };

    const plan = await repo.planByKey(tx, meta.abacco_plan_key);
    const business = await repo.business(tx, businessId);
    if (!plan || !business || !planFitsBusiness(plan, business)) {
      // Money was taken for a plan that no longer fits: never silently drop it.
      logger.error({ businessId, plan: meta.abacco_plan_key, session: session.id }, 'paid checkout for an unavailable plan');
      throw new BusinessRuleError('The paid plan is no longer available for this business. Abacco support has been alerted.', 'PLAN_UNAVAILABLE');
    }
    const now = new Date();
    const end = addMonths(now, interval === 'YEARLY' ? 12 : 1);
    const amountCents = Number(session.amount_total ?? priceFor(plan, interval));
    const invoice = await repo.createInvoice(tx, {
      number: await nextPlatformInvoiceNumber(tx), accountId: sub.accountId, subscriptionId: sub.id, amountCents,
      currency: String(session.currency || sub.currency || 'USD').toUpperCase(), status: 'paid', method: 'stripe',
      externalRef: invoiceRef, periodStart: now, periodEnd: end, paidAt: now,
    });
    const updated = await repo.update(tx, sub.id, {
      planId: plan.id, interval, priceCents: priceFor(plan, interval), status: 'ACTIVE', currentPeriodEnd: end,
      trialEndsAt: null, cancelledAt: null, externalRef: idOf(session.subscription) ?? sub.externalRef,
    });
    await repo.addEvent(tx, {
      subscriptionId: sub.id, type: 'checkout_completed', fromStatus: sub.status, toStatus: 'ACTIVE',
      details: { from: sub.plan?.key, to: plan.key, interval, invoice: invoice.number, amountCents }, actorType: actor.actorType || 'stripe', actorId: actor.userId ?? null,
    });
    await writeAudit(tx, { accountId: sub.accountId, businessId, userId: actor.userId ?? null, ip: actor.ip, requestId: actor.requestId }, 'subscription.checkout_completed', {
      entity: 'subscription', entityId: sub.id, before: { plan: sub.plan?.key, status: sub.status }, after: { plan: plan.key, status: 'ACTIVE', interval, invoice: invoice.number },
    });
    return { subscription: updated, invoice, alreadyApplied: false };
  });
  invalidateTenantContext();
  return result;
}

/** Owner self-serve upgrade: list options, open hosted Stripe Checkout, confirm on return. */
export const subscriptionCheckoutService = {
  async options(ctx) {
    const [sub, plans] = await Promise.all([repo.findByBusiness(mainDb, ctx.businessId), repo.publicPlans(mainDb)]);
    const business = { engine: ctx.engine, type: ctx.businessType };
    return {
      data: {
        current: sub ? {
          planKey: sub.plan.key, planName: sub.plan.name, isTrial: sub.plan.isTrial, status: sub.status, interval: sub.interval,
          priceCents: Number(sub.priceCents), periodEnd: sub.currentPeriodEnd, trialEndsAt: sub.trialEndsAt,
          planState: computePlanState(sub), stripeLinked: Boolean(sub.externalRef),
        } : null,
        plans: sellablePlans(plans, business),
        payments: paymentsInfo(),
      },
    };
  },

  async start(ctx, auth, { planKey, interval }, idempotencyKey) {
    if (!auth?.isOwner) throw new ForbiddenError('Only the Super Admin can buy or change a plan.', 'OWNER_ONLY');
    if (!stripeBilling.isConfigured()) {
      throw new BusinessRuleError('Online payment is not set up yet. Your business keeps its free trial; you can upgrade once payments are enabled.', 'PAYMENTS_NOT_CONFIGURED');
    }
    const [sub, plan] = await Promise.all([repo.findByBusiness(mainDb, ctx.businessId), repo.planByKey(mainDb, planKey)]);
    if (!sub) throw new NotFoundError('Subscription');
    const business = { engine: ctx.engine, type: ctx.businessType };
    if (!plan || plan.isTrial || plan.visibility !== 'public' || !planFitsBusiness(plan, business)) throw new BusinessRuleError('This plan is not available for this business.', 'PLAN_NOT_AVAILABLE');
    const amountCents = priceFor(plan, interval);
    if (amountCents <= 0) throw new BusinessRuleError('This plan has no price for the chosen billing period.', 'PLAN_NOT_AVAILABLE');
    const state = computePlanState(sub).state;
    if (sub.externalRef && !sub.plan.isTrial && ['ACTIVE', 'TRIAL'].includes(state)) {
      throw new ConflictError('This business already has an active paid plan. Contact Abacco support to change it.', 'ALREADY_SUBSCRIBED');
    }

    const base = env.APP_URL.replace(/\/$/, '');
    const session = await stripeBilling.createSubscriptionCheckout({
      amountCents, currency: plan.currency || sub.currency || 'USD', interval,
      productName: `Abacco ${plan.name} (${ctx.businessName})`,
      customerEmail: await repo.userEmail(mainDb, auth.userId),
      successUrl: `${base}/subscription/return?session_id={CHECKOUT_SESSION_ID}&business=${ctx.businessId}`,
      cancelUrl: `${base}/subscription?checkout=cancelled&business=${ctx.businessId}`,
      clientReferenceId: ctx.businessId,
      metadata: { abacco_business_id: ctx.businessId, abacco_account_id: ctx.accountId, abacco_subscription_id: sub.id, abacco_plan_key: plan.key, abacco_interval: interval },
      // Same client key → same Stripe session (Stripe-side idempotency on top of ours).
      idempotencyKey: `abacco-checkout:${ctx.businessId}:${idempotencyKey}`,
    });
    await withTenant(ctx, async (tx) => {
      await repo.addEvent(tx, { subscriptionId: sub.id, type: 'checkout_started', fromStatus: sub.status, toStatus: sub.status, details: { plan: plan.key, interval, amountCents, session: session.id }, actorType: 'owner', actorId: auth.userId });
      await writeAudit(tx, ctx, 'subscription.checkout_started', { entity: 'subscription', entityId: sub.id, after: { plan: plan.key, interval, amountCents } });
    });
    return { data: { checkoutUrl: session.url, sessionId: session.id, mode: stripeBilling.mode() } };
  },

  /** Called by the return page. Reads the session from Stripe (never trusts the browser) and activates once. */
  async confirm(ctx, auth, { sessionId }) {
    if (!stripeBilling.isConfigured()) throw new BusinessRuleError('Online payment is not set up yet.', 'PAYMENTS_NOT_CONFIGURED');
    const session = await stripeBilling.retrieveCheckoutSession(sessionId);
    if (session?.metadata?.abacco_business_id !== ctx.businessId || session?.metadata?.abacco_account_id !== ctx.accountId) throw new NotFoundError('Checkout');
    if (session.status === 'expired') return { data: { status: 'expired' } };
    if (session.status !== 'complete' || !['paid', 'no_payment_required'].includes(session.payment_status)) return { data: { status: 'pending' } };
    const r = await activateFromCheckoutSession(session, { actorType: 'owner', userId: auth.userId, ip: ctx.ip, requestId: ctx.requestId });
    return { data: { status: 'active', alreadyApplied: r.alreadyApplied, planKey: r.subscription.plan.key, planName: r.subscription.plan.name, periodEnd: r.subscription.currentPeriodEnd, invoiceNumber: r.invoice.number } };
  },
};
