import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import { randomUUID } from 'node:crypto';
import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import { env } from '../../shared/config/env.js';
import { mainDb } from '../../shared/db/mainClient.js';
import { AuthError, BusinessRuleError, ValidationError } from '../../shared/errors/index.js';
import { decrypt, encrypt, hashPassword, randomToken, sha256, verifyPassword } from '../../shared/crypto/index.js';
import { invalidatePlatformAdmin } from '../shared/platformAuth.middleware.js';
import { PLATFORM_ROLE_PERMISSIONS } from '../shared/permissions.js';

const ACCESS_TTL = '15m';
const REFRESH_DAYS = 1;
const LOCK_AFTER = 5;
const LOCK_MINUTES = 30;
export const PLATFORM_REFRESH_COOKIE = 'abacco_prt';
export const platformCookieOptions = () => ({ httpOnly: true, secure: env.isProd, sameSite: 'strict', path: '/platform/api/v1/auth', maxAge: REFRESH_DAYS * 86400000 });

const signAccess = (admin, extra = {}) => jwt.sign({ sub: admin.id, role: admin.role, ...extra }, env.PLATFORM_JWT_SECRET, { audience: 'platform', issuer: 'abacco-platform', expiresIn: ACCESS_TTL, jwtid: randomUUID(), algorithm: 'HS256' });
const signMfa = (admin) => jwt.sign({ sub: admin.id, mfa: true }, env.PLATFORM_JWT_SECRET, { audience: 'platform-mfa', issuer: 'abacco-platform', expiresIn: '5m', algorithm: 'HS256' });
const shape = (a) => ({ id: a.id, email: a.email, name: a.name, role: a.role, mfaEnabled: a.mfaEnabled, permissions: [...(PLATFORM_ROLE_PERMISSIONS[a.role] || []), ...(a.permissions || [])] });
const audit = (data) => mainDb.internalAuditLog.create({ data });

async function issue(admin, meta, familyId = randomUUID()) {
  const refresh = randomToken(32);
  await mainDb.platformSession.create({ data: { platformUserId: admin.id, tokenHash: sha256(refresh), familyId, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 200), expiresAt: new Date(Date.now() + REFRESH_DAYS * 86400000) } });
  const mfaSetupPending = env.PLATFORM_MFA_REQUIRED && !admin.mfaEnabled;
  return { accessToken: signAccess(admin, mfaSetupPending ? { msp: 1 } : {}), refreshToken: refresh, admin: shape(admin), mfaSetupRequired: mfaSetupPending };
}

async function checkTotp(admin, code) {
  if (!admin.mfaSecretEnc) return false;
  try { return (await verifyTotp({ secret: decrypt(admin.mfaSecretEnc), token: code, epochTolerance: 30 })).valid; } catch { return false; }
}

export const platformAuthService = {
  async login({ email, password }, meta) {
    const admin = await mainDb.platformUser.findUnique({ where: { email: email.toLowerCase() } });
    const fail = async (reason) => {
      await audit({ platformUserId: admin?.id ?? null, action: 'platform.login.failed', details: { email: email.toLowerCase(), reason }, ip: meta.ip, requestId: meta.requestId });
      throw new AuthError('Email or password is incorrect.', 'INVALID_CREDENTIALS');
    };
    if (!admin) { await hashPassword('timing-equaliser'); return fail('unknown_email'); }
    if (admin.lockedUntil && admin.lockedUntil > new Date()) throw new AuthError('Too many attempts. Try again later.', 'ACCOUNT_LOCKED');
    if (!admin.isActive) return fail('inactive');
    if (!(await verifyPassword(admin.passwordHash, password))) {
      const failed = admin.failedLogins + 1;
      await mainDb.platformUser.update({ where: { id: admin.id }, data: { failedLogins: failed, lockedUntil: failed >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60000) : null } });
      if (failed >= LOCK_AFTER) await audit({ platformUserId: admin.id, action: 'platform.account.locked', ip: meta.ip, requestId: meta.requestId });
      return fail('bad_password');
    }
    await mainDb.platformUser.update({ where: { id: admin.id }, data: { failedLogins: 0, lockedUntil: null } });
    if (admin.mfaEnabled) return { mfaRequired: true, mfaToken: signMfa(admin) };
    await mainDb.platformUser.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } });
    await audit({ platformUserId: admin.id, action: 'platform.login', ip: meta.ip, requestId: meta.requestId });
    return issue(admin, meta);
  },
  async verifyMfa({ mfaToken, code }, meta) {
    let claims;
    try { claims = jwt.verify(mfaToken, env.PLATFORM_JWT_SECRET, { audience: 'platform-mfa', issuer: 'abacco-platform', algorithms: ['HS256'] }); } catch { throw new AuthError('The sign-in step expired. Start again.', 'MFA_TOKEN_INVALID'); }
    const admin = await mainDb.platformUser.findUnique({ where: { id: claims.sub } });
    if (!admin?.isActive || !(await checkTotp(admin, code))) {
      await audit({ platformUserId: claims.sub, action: 'platform.mfa.failed', ip: meta.ip, requestId: meta.requestId });
      throw new AuthError('That code is not valid.', 'MFA_INVALID');
    }
    await mainDb.platformUser.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } });
    await audit({ platformUserId: admin.id, action: 'platform.login', details: { mfa: true }, ip: meta.ip, requestId: meta.requestId });
    return issue(admin, meta);
  },
  async refresh(token, meta) {
    if (!token) throw new AuthError('Please sign in.', 'REFRESH_MISSING');
    const session = await mainDb.platformSession.findUnique({ where: { tokenHash: sha256(token) }, include: { platformUser: true } });
    if (!session) throw new AuthError('Please sign in.', 'REFRESH_INVALID');
    if (session.revokedAt) {
      await mainDb.platformSession.updateMany({ where: { familyId: session.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await audit({ platformUserId: session.platformUserId, action: 'platform.refresh.reuse', ip: meta.ip, requestId: meta.requestId });
      throw new AuthError('Session was revoked. Please sign in.', 'REFRESH_REUSED');
    }
    if (session.expiresAt < new Date() || !session.platformUser.isActive) throw new AuthError('Please sign in.', 'REFRESH_EXPIRED');
    await mainDb.platformSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    return issue(session.platformUser, meta, session.familyId);
  },
  async logout(token) {
    if (token) await mainDb.platformSession.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
  },
  me: async (adminId) => shape(await mainDb.platformUser.findUnique({ where: { id: adminId } })),
  async mfaSetup(adminId) {
    const admin = await mainDb.platformUser.findUnique({ where: { id: adminId } });
    if (admin.mfaEnabled) throw new BusinessRuleError('Two-factor is already on.', 'MFA_ALREADY_ENABLED');
    const secret = generateSecret();
    await mainDb.platformUser.update({ where: { id: adminId }, data: { mfaSecretEnc: encrypt(secret) } });
    const uri = generateURI({ issuer: 'Abacco Platform', label: admin.email, secret });
    return { secret, otpauthUrl: uri, qrDataUrl: await QRCode.toDataURL(uri) };
  },
  async mfaEnable(adminId, code, meta) {
    const admin = await mainDb.platformUser.findUnique({ where: { id: adminId } });
    if (!(await checkTotp(admin, code))) throw new ValidationError({ code: ['That code is not valid.'] }, 'That code is not valid.');
    await mainDb.platformUser.update({ where: { id: adminId }, data: { mfaEnabled: true } });
    await mainDb.platformSession.updateMany({ where: { platformUserId: adminId, revokedAt: null }, data: { revokedAt: new Date() } });
    invalidatePlatformAdmin(adminId);
    await audit({ platformUserId: adminId, action: 'platform.mfa.enabled', ip: meta.ip, requestId: meta.requestId });
    return issue({ ...admin, mfaEnabled: true }, meta);
  },
  async changePassword(adminId, { currentPassword, newPassword }, meta) {
    const admin = await mainDb.platformUser.findUnique({ where: { id: adminId } });
    if (!(await verifyPassword(admin.passwordHash, currentPassword))) throw new AuthError('Current password is incorrect.', 'INVALID_CREDENTIALS');
    await mainDb.platformUser.update({ where: { id: adminId }, data: { passwordHash: await hashPassword(newPassword) } });
    await mainDb.platformSession.updateMany({ where: { platformUserId: adminId, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit({ platformUserId: adminId, action: 'platform.password.changed', ip: meta.ip, requestId: meta.requestId });
    return { changed: true };
  },
};
