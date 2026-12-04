import { ForbiddenError } from '../errors/index.js';

/** Backend enforcement of module access (not just hidden in the UI). Accepts one key or any-of list. */
export function moduleGuard(...moduleKeys) {
  return function guard(req, _res, next) {
    const enabled = req.ctx?.modules || [];
    if (moduleKeys.some((m) => enabled.includes(m))) return next();
    return next(new ForbiddenError('This module is not enabled for this business.', 'MODULE_DISABLED', { module: moduleKeys[0] }));
  };
}
