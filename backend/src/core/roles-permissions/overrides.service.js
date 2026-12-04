import { mainDb } from '../../shared/db/mainClient.js';
import { withTenant } from '../../shared/db/transaction.js';
import { hasPermission } from '../../shared/config/permissions.js';
import { randomToken, sha256, verifyPassword } from '../../shared/crypto/index.js';
import { ForbiddenError, NotFoundError, OverrideRequiredError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';

/**
 * Manager override (architecture §6): action → 409 OVERRIDE_REQUIRED → manager approves with PIN →
 * overrideToken valid 60 s for that permission → client retries with X-Override-Token.
 */
export const overridesService = {
  async request(ctx, { permission, reason, context }) {
    const row = await withTenant(ctx, (tx) => tx.overrideRequest.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, permission, reason, context, requestedById: ctx.userId, expiresAt: new Date(Date.now() + 5 * 60000) } }));
    return { data: { id: row.id, permission, expiresAt: row.expiresAt } };
  },

  async approve(ctx, id, { approverUserId, pin }) {
    return withTenant(ctx, async (tx) => {
      const reqRow = await tx.overrideRequest.findFirst({ where: { id, businessId: ctx.businessId } });
      if (!reqRow || reqRow.status !== 'pending' || reqRow.expiresAt < new Date()) throw new NotFoundError('Approval request');
      if (approverUserId === reqRow.requestedById) throw new ForbiddenError('You cannot approve your own request.', 'SELF_APPROVAL');
      const access = await mainDb.userBusinessAccess.findUnique({ where: { userId_businessId: { userId: approverUserId, businessId: ctx.businessId } }, include: { role: true, user: true } });
      if (!access?.isActive || !access.user.isActive || !access.pinHash || !(await verifyPassword(access.pinHash, pin))) throw new ForbiddenError('Manager PIN is not correct.', 'OVERRIDE_PIN_INVALID');
      if (!hasPermission(access.role.permissions, reqRow.permission)) throw new ForbiddenError('This manager cannot approve that action.', 'OVERRIDE_NOT_ALLOWED');
      const token = randomToken(24);
      await tx.overrideRequest.update({ where: { id }, data: { status: 'approved', approvedById: approverUserId, tokenHash: sha256(token), decidedAt: new Date(), expiresAt: new Date(Date.now() + 60000) } });
      await writeAudit(tx, ctx, 'override.approved', { entity: 'override', entityId: id, meta: { permission: reqRow.permission, approverId: approverUserId, reason: reqRow.reason } });
      return { data: { overrideToken: token, permission: reqRow.permission, expiresInSeconds: 60 } };
    });
  },

  /** Middleware helper: resolves X-Override-Token into ctx.overrides (single use). */
  async resolveToken(ctx, token) {
    if (!token) return [];
    return withTenant(ctx, async (tx) => {
      const row = await tx.overrideRequest.findFirst({ where: { businessId: ctx.businessId, tokenHash: sha256(token), status: 'approved' } });
      if (!row || row.expiresAt < new Date()) return [];
      await tx.overrideRequest.update({ where: { id: row.id }, data: { status: 'used' } });
      return [{ permission: row.permission, approverId: row.approvedById, requestId: row.id }];
    });
  },
};

/** For services: allow when the role has the permission, or a manager override for it was supplied. */
export function requirePermissionOrOverride(ctx, permission, details) {
  if (hasPermission(ctx.permissions, permission)) return { approvedBy: ctx.userId };
  const o = (ctx.overrides || []).find((x) => x.permission === permission);
  if (o) return { approvedBy: o.approverId };
  throw new OverrideRequiredError(permission, details);
}

export function overrideTokenMiddleware(req, _res, next) {
  const token = req.get('x-override-token');
  if (!token || !req.ctx) return next();
  overridesService.resolveToken(req.ctx, token).then((list) => { req.ctx.overrides = list; next(); }).catch(next);
}
