import { mainDb } from '../../shared/db/mainClient.js';
import { subscriptionsRepository as repo } from './subscriptions.repository.js';
import { computeLimits, computePlanState } from './entitlements.js';

/** Customer-side view of the business subscription (the Platform Admin manages it). */
export const subscriptionsService = {
  async current(ctx) {
    const sub = await repo.findByBusiness(mainDb, ctx.businessId);
    if (!sub) return { data: null };
    const [events, invoices] = await Promise.all([repo.events(mainDb, sub.id), repo.invoices(mainDb, ctx.accountId)]);
    return { data: { ...sub, planState: computePlanState(sub), limits: computeLimits(sub.plan, sub), events, invoices } };
  },
  plans: async () => ({ data: await repo.publicPlans(mainDb) }),
  /** Marketing-site price list: public plans only, and only the fields a visitor needs (no ids, Stripe refs or internal flags). */
  async publicCatalog() {
    const plans = await repo.publicPlans(mainDb);
    return { data: plans.map(toPublicPlan) };
  },
};

const PUBLIC_PLAN_FIELDS = ['key', 'name', 'engines', 'businessTypes', 'monthlyPriceCents', 'yearlyPriceCents', 'currency', 'trialDays', 'isTrial', 'modules', 'maxUsers', 'maxBranches', 'maxDevices', 'sortOrder'];
export const toPublicPlan = (plan) => Object.fromEntries(PUBLIC_PLAN_FIELDS.filter((f) => plan[f] !== undefined).map((f) => [f, plan[f]]));
