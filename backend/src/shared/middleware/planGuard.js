import { PlanLimitError } from '../errors/index.js';

/**
 * Enforces the plan state machine (Blueprint 4.15):
 *  GRACE → everything works · LIMITED (sell_only) → only routes marked sell:true, plus reads of POS data
 *  LIMITED (read_only) → GET only · SUSPENDED → only owner billing/export endpoints.
 */
export function planGuard({ sell = false, always = false } = {}) {
  return function guard(req, _res, next) {
    const state = req.ctx?.plan?.state;
    if (always || !state || ['TRIAL', 'ACTIVE', 'GRACE'].includes(state)) return next();
    if (state === 'LIMITED') {
      const mode = req.ctx.plan.limitedMode;
      if (mode === 'read_only' && req.method === 'GET') return next();
      if (mode !== 'read_only' && (sell || req.method === 'GET')) return next();
      return next(new PlanLimitError('Your plan has expired. Only selling is available until the plan is renewed.', 'PLAN_LIMITED'));
    }
    return next(new PlanLimitError('Your plan has expired. This account has been deactivated. To restore access, contact your Super Admin or Admin.', 'PLAN_EXPIRED'));
  };
}
