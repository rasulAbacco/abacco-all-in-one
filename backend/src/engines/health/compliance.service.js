import { withHealth, logPhi } from './health.db.js';

/** PHI access log review (who looked at which patient, when, why). Viewing the log is itself logged. */
export const complianceService = {
  accessLog: (ctx, { patientId, userId, from, to, breakGlass, limit }) => withHealth(ctx, async (tx) => {
    const where = { businessId: ctx.businessId, ...(patientId ? { patientId } : {}), ...(userId ? { userId } : {}), ...(breakGlass ? { breakGlass: true } : {}) };
    if (from || to) where.createdAt = { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lt: new Date(to) } : {}) };
    const rows = await tx.phiAccessLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit });
    await logPhi(tx, ctx, { patientId: patientId || null, action: 'view', section: 'phi_access_log' });
    return { data: rows };
  }),
  summary: (ctx) => withHealth(ctx, async (tx) => {
    const since = new Date(Date.now() - 30 * 86400000);
    const [byUser, breakGlass] = await Promise.all([
      tx.phiAccessLog.groupBy({ by: ['userId'], where: { businessId: ctx.businessId, createdAt: { gte: since } }, _count: true }),
      tx.phiAccessLog.count({ where: { businessId: ctx.businessId, breakGlass: true, createdAt: { gte: since } } }),
    ]);
    return { data: { since, accessesByUser: byUser.map((r) => ({ userId: r.userId, count: r._count })), breakGlassCount: breakGlass } };
  }),
};
