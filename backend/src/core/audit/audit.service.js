import { withTenant } from '../../shared/db/transaction.js';
import { auditRepository } from './audit.repository.js';

const SENSITIVE = /password|pin|secret|token|hash|card|cvv/i;
function scrub(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  return Object.fromEntries(Object.entries(obj).filter(([k]) => !SENSITIVE.test(k)).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v]));
}

/** Append-only audit entry, written inside the caller's transaction. Public API of the audit module. */
export function writeAudit(tx, ctx, action, { entity, entityId, before, after, meta } = {}) {
  return auditRepository.create(tx, {
    accountId: ctx.accountId, businessId: ctx.businessId ?? null, userId: ctx.userId ?? null,
    action, entity, entityId: entityId ? String(entityId) : null,
    before: before ? scrub(before) : undefined, after: after ? scrub(after) : undefined,
    meta: { ...(meta || {}), ...(ctx.impersonatedBy ? { impersonatedBy: ctx.impersonatedBy } : {}) },
    ip: ctx.ip ?? null, requestId: ctx.requestId ?? null,
  });
}

export const auditService = {
  list: (ctx, query) => withTenant(ctx, (tx) => auditRepository.list(tx, ctx, query)),
};
