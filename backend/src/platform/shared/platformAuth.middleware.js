import jwt from 'jsonwebtoken';
import { env } from '../../shared/config/env.js';
import { mainDb } from '../../shared/db/mainClient.js';
import { AuthError, ForbiddenError } from '../../shared/errors/index.js';
import { TtlCache } from '../../shared/cache/redis.js';
import { platformCan } from './permissions.js';

const cache = new TtlCache(10_000);
export const invalidatePlatformAdmin = (id) => cache.delete(id);

/** IP allowlist for the whole Platform Admin API (empty = allow all, e.g. development). */
export function platformIpAllowlist(req, _res, next) {
  const list = env.platformIpAllowlist;
  if (!list.length) return next();
  const ip = (req.ip || '').replace(/^::ffff:/, '');
  return list.includes(ip) ? next() : next(new ForbiddenError('Not allowed from this network.', 'IP_NOT_ALLOWED'));
}

/**
 * Platform tokens: PLATFORM_JWT_SECRET + audience "platform". Customer tokens use another secret and audience,
 * so they can never authenticate here (and platform tokens never work on the customer API).
 */
export async function platformAuthenticate(req, _res, next) {
  try {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new AuthError('Please sign in.', 'TOKEN_MISSING');
    let claims;
    try { claims = jwt.verify(token, env.PLATFORM_JWT_SECRET, { audience: 'platform', issuer: 'abacco-platform', algorithms: ['HS256'] }); } catch (err) {
      throw new AuthError(err.name === 'TokenExpiredError' ? 'Session expired.' : 'Invalid session.', err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID');
    }
    let admin = cache.get(claims.sub);
    if (!admin) {
      admin = await mainDb.platformUser.findUnique({ where: { id: claims.sub }, select: { id: true, email: true, name: true, role: true, permissions: true, isActive: true, mfaEnabled: true, updatedAt: true } });
      if (admin) cache.set(claims.sub, admin);
    }
    if (!admin || !admin.isActive) throw new AuthError('Session was revoked.', 'TOKEN_REVOKED');
    req.admin = { ...admin, mfaSetupPending: !!claims.msp };
    next();
  } catch (err) { next(err); }
}

/** While MFA setup is pending (PLATFORM_MFA_REQUIRED) only the auth/MFA endpoints are reachable. */
export function requireMfaComplete(req, _res, next) {
  if (req.admin?.mfaSetupPending) return next(new ForbiddenError('Set up two-factor authentication to continue.', 'MFA_SETUP_REQUIRED'));
  next();
}

export const platformAuthorize = (...perms) => (req, _res, next) => (perms.some((p) => platformCan(req.admin, p)) ? next() : next(new ForbiddenError('You do not have permission for this.', 'PLATFORM_FORBIDDEN', { required: perms })));
