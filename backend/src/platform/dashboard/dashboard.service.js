import { withSystem } from '../../shared/db/transaction.js';
import { toPlain } from '../../shared/db/serialize.js';

const DAY = 86400000;

/** Platform KPIs. Business data is read with RLS bypass (platform scope) and only aggregated. */
export const platformDashboardService = {
  get: () => withSystem(async (tx) => {
    const now = new Date();
    const [accounts, accountsByStatus, businessesByType, subsByStatus, trialsExpiring, newAccounts30, openTickets, errors24, failedJobs24] = await Promise.all([
      tx.account.count(),
      tx.account.groupBy({ by: ['status'], _count: true }),
      tx.business.groupBy({ by: ['type', 'engine'], where: { deletedAt: null }, _count: true }),
      tx.subscription.groupBy({ by: ['status'], _count: true }),
      tx.subscription.count({ where: { status: 'TRIAL', trialEndsAt: { gte: now, lte: new Date(now.getTime() + 7 * DAY) } } }),
      tx.account.count({ where: { createdAt: { gte: new Date(now.getTime() - 30 * DAY) } } }),
      tx.supportTicket.count({ where: { status: { in: ['open', 'pending_abacco'] } } }),
      tx.errorEvent.count({ where: { createdAt: { gte: new Date(now.getTime() - DAY) } } }),
      tx.jobRun.count({ where: { status: 'failed', startedAt: { gte: new Date(now.getTime() - DAY) } } }),
    ]);
    const [mrr] = toPlain(await tx.$queryRaw`
      SELECT COALESCE(SUM(CASE WHEN interval = 'YEARLY' THEN price_cents / 12 ELSE price_cents END),0)::bigint AS "mrrCents", COUNT(*)::int AS paying
      FROM platform.subscriptions WHERE status IN ('ACTIVE','GRACE')`);
    const [gmv] = toPlain(await tx.$queryRaw`
      SELECT COUNT(*)::int AS orders, COALESCE(SUM(total_cents),0)::bigint AS "gmvCents"
      FROM core.orders WHERE status IN ('PAID','PARTIALLY_REFUNDED','REFUNDED') AND closed_at >= now() - interval '24 hours'`);
    const signups = toPlain(await tx.$queryRaw`
      SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, COUNT(*)::int AS count FROM platform.accounts
      WHERE created_at >= now() - interval '30 days' GROUP BY 1 ORDER BY 1`);
    const [usage] = toPlain(await tx.$queryRaw`SELECT COALESCE(SUM(count),0)::int AS requests, COALESCE(SUM(errors),0)::int AS errors FROM platform.api_usage_daily WHERE day = current_date`);
    return {
      data: {
        accounts: { total: accounts, byStatus: accountsByStatus.map((a) => ({ status: a.status, count: a._count })), new30d: newAccounts30, signups },
        businesses: { total: businessesByType.reduce((s, b) => s + b._count, 0), byType: businessesByType.map((b) => ({ type: b.type, engine: b.engine, count: b._count })) },
        subscriptions: { byStatus: subsByStatus.map((s) => ({ status: s.status, count: s._count })), trialsExpiring7d: trialsExpiring, mrrCents: mrr.mrrCents, paying: mrr.paying },
        activity: { orders24h: gmv.orders, gmv24hCents: gmv.gmvCents, apiRequestsToday: usage.requests, apiErrorsToday: usage.errors },
        health: { openTickets, errors24h: errors24, failedJobs24h: failedJobs24 },
      },
    };
  }),
};
