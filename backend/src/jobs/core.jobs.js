import { withSystem } from '../shared/db/transaction.js';
import { computePlanState } from '../core/subscriptions/entitlements.js';
import { registerJob } from './registry.js';
import { invalidateTenantContext } from '../core/businesses/tenantContext.service.js';

const DAY = 86400000;
const REMIND_DAYS = [7, 3, 1];

async function notifyOwners(tx, sub, { type, title, body, data }) {
  await tx.notification.create({ data: { accountId: sub.accountId, businessId: sub.businessId, type, title, body, data, channel: 'in_app', status: 'sent' } });
}

/**
 * Subscription state machine (TRIAL/ACTIVE → GRACE → LIMITED → SUSPENDED). The API computes the live state on
 * every request; this job persists transitions, records subscription events and warns owners before expiry.
 * Manually SUSPENDED / CANCELLED subscriptions are never touched.
 */
export async function subscriptionLifecycle({ now = new Date() } = {}) {
  const result = await withSystem(async (tx) => {
    const subs = await tx.subscription.findMany({ where: { status: { in: ['TRIAL', 'ACTIVE', 'GRACE', 'LIMITED'] } } });
    let transitions = 0; let reminders = 0;
    for (const s of subs) {
      const { state, daysLeft } = computePlanState(s, now);
      if (state !== s.status) {
        await tx.subscription.update({ where: { id: s.id }, data: { status: state } });
        await tx.subscriptionEvent.create({ data: { subscriptionId: s.id, type: 'auto_transition', fromStatus: s.status, toStatus: state, details: { at: now.toISOString() }, actorType: 'system' } });
        const msg = { GRACE: 'Your plan has expired. Everything still works during the grace period — renew to avoid interruption.', LIMITED: 'Your plan has expired. Only selling is available until you renew.', SUSPENDED: 'Your plan has expired and the business has been deactivated. Renew to restore access.' }[state];
        if (msg) await notifyOwners(tx, s, { type: 'plan.state', title: `Plan ${state.toLowerCase()}`, body: msg, data: { state } });
        transitions += 1;
      } else if (daysLeft && REMIND_DAYS.includes(daysLeft)) {
        const periodEnd = (s.status === 'TRIAL' && s.trialEndsAt ? s.trialEndsAt : s.currentPeriodEnd).toISOString();
        const already = await tx.subscriptionEvent.findFirst({ where: { subscriptionId: s.id, type: 'expiry_reminder', details: { path: ['key'], equals: `${periodEnd}:${daysLeft}` } } });
        if (!already) {
          await tx.subscriptionEvent.create({ data: { subscriptionId: s.id, type: 'expiry_reminder', details: { key: `${periodEnd}:${daysLeft}`, daysLeft }, actorType: 'system' } });
          await notifyOwners(tx, s, { type: 'plan.expiring', title: `${s.status === 'TRIAL' ? 'Trial' : 'Plan'} ends in ${daysLeft} day${daysLeft > 1 ? 's' : ''}`, body: 'Renew now to keep every feature running.', data: { daysLeft } });
          reminders += 1;
        }
      }
    }
    return { checked: subs.length, transitions, reminders };
  });
  // API instances cache tenant context for 10 s; clear this process's copy so in-process callers see it at once.
  if (result.transitions) invalidateTenantContext();
  return result;
}

/** Housekeeping: expired idempotency keys, refresh tokens, override requests, old published outbox rows. */
export async function cleanup({ now = new Date() } = {}) {
  return withSystem(async (tx) => {
    const idem = await tx.idempotencyKey.deleteMany({ where: { expiresAt: { lt: now } } });
    const refresh = await tx.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 7 * DAY) } } });
    const platformSessions = await tx.platformSession.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 7 * DAY) } } });
    const overrides = await tx.overrideRequest.updateMany({ where: { status: 'pending', expiresAt: { lt: now } }, data: { status: 'expired' } });
    const outbox = await tx.outboxEvent.deleteMany({ where: { publishedAt: { lt: new Date(now.getTime() - 7 * DAY) } } });
    return { idempotencyKeys: idem.count, refreshTokens: refresh.count, platformSessions: platformSessions.count, overridesExpired: overrides.count, outboxPruned: outbox.count };
  });
}

let done = false;
export function registerCoreJobs() {
  if (done) return;
  done = true;
  registerJob({ name: 'subscription-lifecycle', everyMinutes: 60, run: subscriptionLifecycle });
  registerJob({ name: 'cleanup', everyMinutes: 360, run: cleanup });
}
