import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { env } from '../../shared/config/env.js';

/** Customer access token: aud=customer, 15 min. Platform tokens use PLATFORM_JWT_SECRET + aud=platform. */
export function signAccessToken(user, extra = {}) {
  return jwt.sign(
    { sub: user.id, acc: user.accountId, tv: user.tokenVersion, ...extra },
    env.JWT_SECRET,
    { audience: 'customer', issuer: 'abacco', expiresIn: extra.pin ? '12h' : env.ACCESS_TOKEN_TTL, jwtid: randomUUID(), algorithm: 'HS256' },
  );
}

/** Short-lived token between password and MFA steps. */
export function signMfaToken(user) {
  return jwt.sign({ sub: user.id, acc: user.accountId }, env.JWT_REFRESH_SECRET, { audience: 'mfa', issuer: 'abacco', expiresIn: '5m', algorithm: 'HS256' });
}
export function verifyMfaToken(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, { audience: 'mfa', issuer: 'abacco', algorithms: ['HS256'] });
}

export const REFRESH_COOKIE = 'abacco_rt';
export function refreshCookieOptions() {
  return { httpOnly: true, secure: env.isProd, sameSite: 'strict', path: '/api/v1/auth', maxAge: env.REFRESH_TOKEN_DAYS * 86400000 };
}
