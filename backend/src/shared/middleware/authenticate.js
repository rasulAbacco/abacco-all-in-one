import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AuthError, ForbiddenError } from '../errors/index.js';

/**
 * Customer access-token check (aud=customer). Platform tokens use another secret + audience and fail here.
 * `loadUser(userId)` returns { id, accountId, isActive, tokenVersion, accountStatus } (cached by core/auth).
 */
export function createAuthenticate({ loadUser }) {
  return async function authenticate(req, _res, next) {
    try {
      const header = req.get('authorization') || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : null;
      if (!token) throw new AuthError('Please sign in.', 'TOKEN_MISSING');
      let claims;
      try {
        claims = jwt.verify(token, env.JWT_SECRET, { audience: 'customer', issuer: 'abacco', algorithms: ['HS256'] });
      } catch (err) {
        throw new AuthError(err.name === 'TokenExpiredError' ? 'Session expired.' : 'Invalid session.', err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID');
      }
      const user = await loadUser(claims.sub);
      if (!user || !user.isActive || user.tokenVersion !== claims.tv || user.accountId !== claims.acc) throw new AuthError('Session was revoked.', 'TOKEN_REVOKED');
      if (user.accountStatus === 'SUSPENDED' || user.accountStatus === 'CLOSED') throw new ForbiddenError('This account has been deactivated. Contact Abacco support.', 'ACCOUNT_SUSPENDED');
      req.auth = { userId: user.id, userName: user.name, accountId: user.accountId, isOwner: user.isOwner, impersonatedBy: claims.act || null, pinBusinessId: claims.pin || null };
      next();
    } catch (err) { next(err); }
  };
}
