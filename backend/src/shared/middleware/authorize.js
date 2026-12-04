import { ForbiddenError } from '../errors/index.js';
import { hasPermission } from '../config/permissions.js';

/** Permission-key check against the role resolved by the tenant middleware. Any-of semantics. */
export function authorize(...keys) {
  return function check(req, _res, next) {
    const granted = req.ctx?.permissions || [];
    if (keys.some((k) => hasPermission(granted, k))) return next();
    return next(new ForbiddenError("You don't have permission for this action.", 'PERMISSION_DENIED', { permission: keys[0] }));
  };
}

export const can = (ctx, key) => hasPermission(ctx?.permissions || [], key);
