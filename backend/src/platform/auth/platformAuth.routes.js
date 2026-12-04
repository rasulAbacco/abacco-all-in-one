import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { validate } from '../../shared/middleware/validate.js';
import { platformLimiter } from '../../shared/middleware/rateLimiter.js';
import { ForbiddenError } from '../../shared/errors/index.js';
import { platformAuthenticate } from '../shared/platformAuth.middleware.js';
import { platformAuthService as s, PLATFORM_REFRESH_COOKIE, platformCookieOptions } from './platformAuth.service.js';

const meta = (req) => ({ ip: req.ip, userAgent: req.get('user-agent'), requestId: req.id });
const password = z.string().min(12, 'At least 12 characters.').max(200).regex(/[A-Z]/, 'Add an uppercase letter.').regex(/[a-z]/, 'Add a lowercase letter.').regex(/\d/, 'Add a number.');
const csrf = (req, _res, next) => (req.get('x-requested-with') === 'abacco' ? next() : next(new ForbiddenError('Missing request header.', 'CSRF')));
const sendTokens = (res, out) => {
  if (out.refreshToken) res.cookie(PLATFORM_REFRESH_COOKIE, out.refreshToken, platformCookieOptions());
  const { refreshToken, ...body } = out;
  res.json({ data: body });
};

export const platformAuthRoutes = Router();
platformAuthRoutes.post('/login', platformLimiter, validate({ body: z.object({ email: z.string().email(), password: z.string().min(1).max(200) }) }), h(async (req, res) => sendTokens(res, await s.login(req.valid.body, meta(req)))));
platformAuthRoutes.post('/mfa/verify', platformLimiter, validate({ body: z.object({ mfaToken: z.string().min(10), code: z.string().regex(/^\d{6}$/) }) }), h(async (req, res) => sendTokens(res, await s.verifyMfa(req.valid.body, meta(req)))));
platformAuthRoutes.post('/refresh', csrf, h(async (req, res) => sendTokens(res, await s.refresh(req.cookies?.[PLATFORM_REFRESH_COOKIE], meta(req)))));
platformAuthRoutes.post('/logout', csrf, h(async (req, res) => { await s.logout(req.cookies?.[PLATFORM_REFRESH_COOKIE]); res.clearCookie(PLATFORM_REFRESH_COOKIE, { path: '/platform/api/v1/auth' }); res.json({ data: { ok: true } }); }));
platformAuthRoutes.get('/me', platformAuthenticate, h(async (req, res) => res.json({ data: { ...(await s.me(req.admin.id)), mfaSetupRequired: req.admin.mfaSetupPending } })));
platformAuthRoutes.post('/mfa/setup', platformAuthenticate, h(async (req, res) => res.json({ data: await s.mfaSetup(req.admin.id) })));
platformAuthRoutes.post('/mfa/enable', platformAuthenticate, validate({ body: z.object({ code: z.string().regex(/^\d{6}$/) }) }), h(async (req, res) => sendTokens(res, await s.mfaEnable(req.admin.id, req.valid.body.code, meta(req)))));
platformAuthRoutes.post('/change-password', platformAuthenticate, validate({ body: z.object({ currentPassword: z.string().min(1), newPassword: password }) }), h(async (req, res) => res.json({ data: await s.changePassword(req.admin.id, req.valid.body, meta(req)) })));
export { password as platformPasswordSchema };
