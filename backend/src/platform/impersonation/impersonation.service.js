import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { env } from '../../shared/config/env.js';
import { withSystem } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { platformAudit } from '../shared/platformAudit.js';

/**
 * Audited impersonation: issues a short-lived customer access token for one user of the account with an
 * `act` claim naming the platform admin. No refresh token. Logged in the internal audit AND the customer's
 * own audit log (customers can see that Abacco support accessed their account).
 */
export const impersonationService = {
  start: (req, { accountId, userId, businessId, reason, minutes }) => withSystem(async (tx) => {
    const account = await tx.account.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundError('Account');
    if (account.status !== 'ACTIVE') throw new BusinessRuleError('Reactivate the account before signing in as it.', 'ACCOUNT_NOT_ACTIVE');
    const user = userId ? await tx.user.findFirst({ where: { id: userId, accountId } }) : await tx.user.findFirst({ where: { accountId, isOwner: true, isActive: true } });
    if (!user || !user.isActive) throw new NotFoundError('User');
    const access = await tx.userBusinessAccess.findMany({ where: { userId: user.id, isActive: true }, include: { business: { select: { id: true, name: true, type: true, engine: true } } } });
    const business = businessId ? access.find((a) => a.businessId === businessId)?.business : access[0]?.business;
    if (!business) throw new BusinessRuleError('That user has no access to the business.', 'NO_ACCESS');
    const ttl = Math.min(minutes || 30, 60);
    const token = jwt.sign({ sub: user.id, acc: user.accountId, tv: user.tokenVersion, act: req.admin.id }, env.JWT_SECRET, { audience: 'customer', issuer: 'abacco', expiresIn: `${ttl}m`, jwtid: randomUUID(), algorithm: 'HS256' });
    await platformAudit(tx, req, 'impersonation.started', { targetType: 'user', targetId: user.id, accountId, details: { reason, businessId: business.id, minutes: ttl, adminEmail: req.admin.email } });
    await tx.auditLog.create({ data: { accountId, businessId: business.id, userId: user.id, action: 'impersonation.started', entity: 'user', entityId: user.id, meta: { byAbaccoStaff: true, adminName: req.admin.name, reason, minutes: ttl }, ip: req.ip, requestId: req.id } });
    return { data: { accessToken: token, expiresInMinutes: ttl, user: { id: user.id, name: user.name, email: user.email }, business, businesses: access.map((a) => a.business) } };
  }),
};
