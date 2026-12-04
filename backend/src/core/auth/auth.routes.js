import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { validate } from '../../shared/middleware/validate.js';
import { authLimiter } from '../../shared/middleware/rateLimiter.js';
import { ForbiddenError } from '../../shared/errors/index.js';
import { authController as c } from './auth.controller.js';
import * as v from './auth.validation.js';

/** CSRF guard for cookie-authenticated endpoints: browsers cannot add this header cross-site without CORS. */
const csrfHeader = (req, _res, next) => (req.get('x-requested-with') === 'abacco' ? next() : next(new ForbiddenError('Missing request header.', 'CSRF')));

/** Public auth routes (no access token). */
export function publicAuthRoutes() {
  const r = Router();
  r.post('/login', authLimiter, validate({ body: v.loginBody }), h(c.login));
  r.post('/mfa/verify', authLimiter, validate({ body: v.mfaVerifyBody }), h(c.verifyMfa));
  r.post('/refresh', csrfHeader, h(c.refresh));
  r.post('/logout', csrfHeader, h(c.logout));
  r.post('/password/forgot', authLimiter, validate({ body: v.forgotBody }), h(c.forgot));
  r.post('/password/reset', authLimiter, validate({ body: v.resetBody }), h(c.reset));
  return r;
}

/** Abacco staff signed in as a customer (impersonation) cannot change credentials or MFA. */
const noImpersonation = (req, _res, next) => (req.auth?.impersonatedBy ? next(new ForbiddenError('Not available while Abacco support is signed in as you.', 'IMPERSONATION_RESTRICTED')) : next());

/** Authenticated (no tenant) auth routes. */
export function privateAuthRoutes() {
  const r = Router();
  r.get('/me', h(c.me));
  r.use(noImpersonation);
  r.post('/logout-all', h(c.logoutAll));
  r.post('/password/change', validate({ body: v.changePasswordBody }), h(c.changePassword));
  r.post('/mfa/setup', h(c.mfaSetup));
  r.post('/mfa/enable', validate({ body: v.mfaCodeBody }), h(c.mfaEnable));
  r.post('/mfa/disable', validate({ body: v.mfaDisableBody }), h(c.mfaDisable));
  return r;
}

/** Tenant-scoped auth routes (POS PIN switching). */
export function tenantAuthRoutes() {
  const r = Router();
  r.get('/pin/users', h(c.pinUsers));
  r.post('/pin', authLimiter, validate({ body: v.pinBody }), h(c.pinLogin));
  r.post('/pin/set', noImpersonation, validate({ body: v.setPinBody }), h(c.setPin));
  return r;
}
