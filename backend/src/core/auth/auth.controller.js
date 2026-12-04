import { authService } from './auth.service.js';
import { REFRESH_COOKIE, refreshCookieOptions } from './auth.tokens.js';

const meta = (req) => ({ ip: req.ip, userAgent: req.get('user-agent'), deviceId: req.get('x-device-id') });

function sendSession(res, session) {
  const { refreshToken, ...rest } = session;
  if (refreshToken) res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
  res.json({ data: rest });
}

export const authController = {
  login: async (req, res) => {
    const result = await authService.login(req.valid.body, meta(req));
    if (result.mfaRequired) return res.json({ data: result });
    sendSession(res, result);
  },
  verifyMfa: async (req, res) => sendSession(res, await authService.verifyMfa(req.valid.body, meta(req))),
  refresh: async (req, res) => sendSession(res, await authService.refresh(req.cookies?.[REFRESH_COOKIE], meta(req))),
  logout: async (req, res) => {
    await authService.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions(), maxAge: undefined });
    res.json({ data: { ok: true } });
  },
  logoutAll: async (req, res) => {
    await authService.logoutAll(req.auth.userId);
    res.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions(), maxAge: undefined });
    res.json({ data: { ok: true } });
  },
  me: async (req, res) => res.json({ data: await authService.me(req.auth.userId) }),
  forgot: async (req, res) => {
    const token = await authService.forgotPassword(req.valid.body);
    res.json({ data: { ok: true, ...(token ? { testToken: token } : {}) } });
  },
  reset: async (req, res) => { await authService.resetPassword(req.valid.body); res.json({ data: { ok: true } }); },
  changePassword: async (req, res) => { await authService.changePassword(req.auth.userId, req.valid.body); res.json({ data: { ok: true } }); },
  mfaSetup: async (req, res) => res.json({ data: await authService.mfaSetup(req.auth.userId) }),
  mfaEnable: async (req, res) => res.json({ data: await authService.mfaEnable(req.auth.userId, req.valid.body) }),
  mfaDisable: async (req, res) => { await authService.mfaDisable(req.auth.userId, req.valid.body); res.json({ data: { ok: true } }); },
  pinUsers: async (req, res) => res.json(await authService.pinUsers(req.ctx)),
  pinLogin: async (req, res) => res.json({ data: await authService.pinLogin(req.ctx, req.valid.body) }),
  setPin: async (req, res) => { await authService.setPin(req.auth.userId, req.ctx.businessId, req.valid.body); res.json({ data: { ok: true } }); },
};
