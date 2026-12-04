import { ForbiddenError } from '../errors/index.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves the active business from X-Business-Id and the user's access row (never trusts the client for
 * account or role). `loadContext(userId, businessId)` returns null when the user has no access.
 */
export function createTenant({ loadContext }) {
  return async function tenant(req, _res, next) {
    try {
      const businessId = req.get('x-business-id');
      if (!businessId || !UUID.test(businessId)) throw new ForbiddenError('Select a business first.', 'TENANT_REQUIRED');
      if (req.auth.pinBusinessId && req.auth.pinBusinessId !== businessId) throw new ForbiddenError('This PIN session is for another business.', 'TENANT_DENIED');
      const ctx = await loadContext(req.auth.userId, businessId);
      if (!ctx || ctx.accountId !== req.auth.accountId) throw new ForbiddenError("You don't have access to this business.", 'TENANT_DENIED');
      req.ctx = { ...ctx, userId: req.auth.userId, userName: req.auth.userName, requestId: req.id, ip: req.ip, deviceId: req.get('x-device-id') || null, impersonatedBy: req.auth.impersonatedBy };
      next();
    } catch (err) { next(err); }
  };
}
