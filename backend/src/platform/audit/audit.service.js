import { withSystem } from '../../shared/db/transaction.js';
import { cursorArgs, paginate } from '../../shared/utils/pagination.js';

const dateRange = (from, to) => (from || to ? { createdAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } } : {});

/** Internal (platform) audit, tenant audit search, and security events. Read-only. */
export const platformAuditService = {
  internal: ({ limit, cursor, action, accountId, adminId, from, to }) => withSystem(async (tx) => paginate(await tx.internalAuditLog.findMany({
    where: { ...(action ? { action: { startsWith: action } } : {}), ...(accountId ? { accountId } : {}), ...(adminId ? { platformUserId: adminId } : {}), ...dateRange(from, to) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }),
  }), limit)),
  tenant: ({ limit, cursor, accountId, businessId, action, from, to }) => withSystem(async (tx) => paginate(await tx.auditLog.findMany({
    where: { ...(accountId ? { accountId } : {}), ...(businessId ? { businessId } : {}), ...(action ? { action: { startsWith: action } } : {}), ...dateRange(from, to) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }),
  }), limit)),
  /** Security events: failed logins, lockouts, refresh-token reuse, MFA changes, impersonation, IP denials. */
  security: ({ days = 7 }) => withSystem(async (tx) => {
    const since = new Date(Date.now() - days * 86400000);
    const failedCustomer = await tx.loginHistory.findMany({ where: { success: false, createdAt: { gte: since } }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, email: true, reason: true, ip: true, createdAt: true, accountId: true } });
    const byIp = await tx.loginHistory.groupBy({ by: ['ip'], where: { success: false, createdAt: { gte: since } }, _count: true, orderBy: { _count: { ip: 'desc' } }, take: 10 });
    const tenantEvents = await tx.auditLog.findMany({ where: { createdAt: { gte: since }, action: { in: ['auth.refresh.reuse', 'auth.locked', 'auth.mfa.enabled', 'auth.mfa.disabled', 'auth.password.reset', 'impersonation.started'] } }, orderBy: { createdAt: 'desc' }, take: 200 });
    const platformEvents = await tx.internalAuditLog.findMany({ where: { createdAt: { gte: since }, action: { in: ['platform.login.failed', 'platform.account.locked', 'platform.refresh.reuse', 'platform.mfa.failed', 'platform.mfa.enabled', 'impersonation.started', 'account.suspended'] } }, orderBy: { createdAt: 'desc' }, take: 200 });
    return { data: { since, summary: { failedCustomerLogins: failedCustomer.length, platformFailures: platformEvents.filter((e) => e.action.endsWith('failed')).length, impersonations: platformEvents.filter((e) => e.action === 'impersonation.started').length }, topFailingIps: byIp.map((r) => ({ ip: r.ip, failures: r._count })), failedCustomerLogins: failedCustomer, tenantEvents, platformEvents } };
  }),
};
