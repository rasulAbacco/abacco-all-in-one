import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import QRCode from 'qrcode';
import { randomUUID } from 'node:crypto';
import { mainDb } from '../../shared/db/mainClient.js';
import { env } from '../../shared/config/env.js';
import { AuthError, BusinessRuleError, ForbiddenError, ValidationError } from '../../shared/errors/index.js';
import { TtlCache } from '../../shared/cache/redis.js';
import { decrypt, encrypt, hashPassword, randomToken, sha256, verifyPassword } from '../../shared/crypto/index.js';
import { authRepository as repo } from './auth.repository.js';
import { signAccessToken, signMfaToken, verifyMfaToken } from './auth.tokens.js';
import { notificationsService } from '../notifications/notifications.service.js';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const userCache = new TtlCache(10_000);

/** Used by the authenticate middleware (cached 10 s; revocations bump tokenVersion and clear the cache). */
export async function loadAuthUser(userId) {
  const hit = userCache.get(userId);
  if (hit !== undefined) return hit;
  const user = await repo.findUserById(mainDb, userId);
  if (!user) { userCache.set(userId, null); return null; }
  const account = await repo.findAccount(mainDb, user.accountId);
  const value = { id: user.id, name: user.name, accountId: user.accountId, isActive: user.isActive, isOwner: user.isOwner, tokenVersion: user.tokenVersion, accountStatus: account?.status };
  userCache.set(userId, value);
  return value;
}
export const invalidateAuthUser = (userId) => (userId ? userCache.delete(userId) : userCache.clear());

function publicUser(u) {
  return { id: u.id, accountId: u.accountId, email: u.email, name: u.name, phone: u.phone, isOwner: u.isOwner, mfaEnabled: u.mfaEnabled, mustChangePassword: u.mustChangePassword };
}

async function businessesFor(userId) {
  const rows = await repo.businessesForUser(mainDb, userId);
  return rows.map((r) => ({ ...r.business, role: r.role }));
}

async function issueSession(user, meta, familyId = randomUUID()) {
  const refreshToken = randomToken(48);
  await repo.createRefresh(mainDb, {
    userId: user.id, tokenHash: sha256(refreshToken), familyId, deviceId: meta.deviceId ?? null,
    ip: meta.ip ?? null, userAgent: meta.userAgent?.slice(0, 300) ?? null,
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86400000),
  });
  return { accessToken: signAccessToken(user), refreshToken, user: publicUser(user), businesses: await businessesFor(user.id) };
}

async function checkTotpOrBackup(user, code) {
  if (!user.mfaSecretEnc) return false;
  if (/^\d{6}$/.test(code)) {
    const result = await verifyTotp({ secret: decrypt(user.mfaSecretEnc), token: code, epochTolerance: 30 });
    if (result?.valid) return true;
  }
  const hashed = sha256(code.replace(/\s|-/g, '').toUpperCase());
  if (user.backupCodes.includes(hashed)) {
    await repo.updateUser(mainDb, user.id, { backupCodes: user.backupCodes.filter((c) => c !== hashed) });
    return true;
  }
  return false;
}

export const authService = {
  async login({ email, password }, meta) {
    const user = await repo.findUserByEmail(mainDb, email);
    const fail = async (reason) => {
      await repo.logLogin(mainDb, { accountId: user?.accountId, userId: user?.id, email, success: false, reason, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 300) });
      throw new AuthError('Email or password is incorrect.', 'INVALID_CREDENTIALS');
    };
    if (!user) { await hashPassword('timing-equaliser'); return fail('unknown_email'); }
    if (user.lockedUntil && user.lockedUntil > new Date()) throw new AuthError('Too many failed attempts. Try again in a few minutes.', 'ACCOUNT_LOCKED');
    if (!(await verifyPassword(user.passwordHash, password))) {
      const failed = user.failedLogins + 1;
      await repo.updateUser(mainDb, user.id, { failedLogins: failed >= MAX_FAILED ? 0 : failed, lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60000) : null });
      return fail(failed >= MAX_FAILED ? 'locked' : 'bad_password');
    }
    if (!user.isActive) return fail('inactive');
    const account = await repo.findAccount(mainDb, user.accountId);
    if (!account || account.status !== 'ACTIVE') throw new ForbiddenError('This account has been deactivated. Contact Abacco support.', 'ACCOUNT_SUSPENDED');
    await repo.updateUser(mainDb, user.id, { failedLogins: 0, lockedUntil: null });
    if (user.mfaEnabled) return { mfaRequired: true, mfaToken: signMfaToken(user) };
    await repo.updateUser(mainDb, user.id, { lastLoginAt: new Date() });
    await repo.logLogin(mainDb, { accountId: user.accountId, userId: user.id, email, success: true, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 300) });
    return issueSession(user, meta);
  },

  async verifyMfa({ mfaToken, code }, meta) {
    let claims;
    try { claims = verifyMfaToken(mfaToken); } catch { throw new AuthError('The sign-in step expired. Start again.', 'MFA_EXPIRED'); }
    const user = await repo.findUserById(mainDb, claims.sub);
    if (!user || !user.isActive) throw new AuthError();
    if (!(await checkTotpOrBackup(user, code))) {
      await repo.logLogin(mainDb, { accountId: user.accountId, userId: user.id, email: user.email, success: false, reason: 'bad_mfa', ip: meta.ip });
      throw new AuthError('The code is not correct.', 'MFA_INVALID');
    }
    await repo.updateUser(mainDb, user.id, { lastLoginAt: new Date() });
    await repo.logLogin(mainDb, { accountId: user.accountId, userId: user.id, email: user.email, success: true, ip: meta.ip });
    return issueSession(user, meta);
  },

  /** Rotating refresh tokens; reuse of a revoked token revokes the whole family (theft detection). */
  async refresh(rawToken, meta) {
    if (!rawToken) throw new AuthError('Please sign in.', 'REFRESH_MISSING');
    const row = await repo.findRefresh(mainDb, sha256(rawToken));
    if (!row) throw new AuthError('Please sign in.', 'REFRESH_INVALID');
    if (row.revokedAt) {
      await repo.revokeFamily(mainDb, row.familyId);
      const owner = await repo.findUserById(mainDb, row.userId);
      if (owner) await mainDb.auditLog.create({ data: { accountId: owner.accountId, userId: owner.id, action: 'auth.refresh.reuse', entity: 'user', entityId: owner.id, ip: meta.ip, meta: { familyId: row.familyId } } });
      throw new AuthError('Session ended for security. Please sign in again.', 'REFRESH_REUSED');
    }
    if (row.expiresAt < new Date()) throw new AuthError('Session expired.', 'REFRESH_EXPIRED');
    const user = await repo.findUserById(mainDb, row.userId);
    const account = user && await repo.findAccount(mainDb, user.accountId);
    if (!user?.isActive || account?.status !== 'ACTIVE') throw new AuthError('Session was revoked.', 'TOKEN_REVOKED');
    const session = await issueSession(user, meta, row.familyId);
    const newRow = await repo.findRefresh(mainDb, sha256(session.refreshToken));
    await repo.revokeRefresh(mainDb, row.id, newRow.id);
    return session;
  },

  async logout(rawToken) {
    if (!rawToken) return;
    const row = await repo.findRefresh(mainDb, sha256(rawToken));
    if (row) await repo.revokeFamily(mainDb, row.familyId);
  },

  async logoutAll(userId) {
    const user = await repo.findUserById(mainDb, userId);
    await repo.updateUser(mainDb, userId, { tokenVersion: user.tokenVersion + 1 });
    await repo.revokeAllForUser(mainDb, userId);
    invalidateAuthUser(userId);
  },

  async me(userId) {
    const user = await repo.findUserById(mainDb, userId);
    if (!user) throw new AuthError();
    return { user: publicUser(user), businesses: await businessesFor(userId) };
  },

  async forgotPassword({ email }) {
    const user = await repo.findUserByEmail(mainDb, email);
    if (!user || !user.isActive) return; // never reveal whether an email exists
    const token = randomToken(32);
    await repo.createReset(mainDb, { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600000) });
    await notificationsService.sendEmail({
      to: user.email, subject: 'Reset your Abacco password',
      text: `Use this link within one hour to reset your password: ${env.APP_URL}/reset-password?token=${token}`,
    });
    return env.isTest ? token : undefined;
  },

  async resetPassword({ token, password }) {
    const row = await repo.findReset(mainDb, sha256(token));
    if (!row || row.usedAt || row.expiresAt < new Date()) throw new BusinessRuleError('This reset link is invalid or expired.', 'RESET_INVALID');
    const user = await repo.findUserById(mainDb, row.userId);
    await repo.updateUser(mainDb, user.id, { passwordHash: await hashPassword(password), mustChangePassword: false, tokenVersion: user.tokenVersion + 1, failedLogins: 0, lockedUntil: null });
    await repo.useReset(mainDb, row.id);
    await repo.revokeAllForUser(mainDb, user.id);
    invalidateAuthUser(user.id);
  },

  async changePassword(userId, { currentPassword, newPassword }) {
    const user = await repo.findUserById(mainDb, userId);
    if (!(await verifyPassword(user.passwordHash, currentPassword))) throw new ValidationError({ currentPassword: ['Current password is not correct.'] });
    await repo.updateUser(mainDb, userId, { passwordHash: await hashPassword(newPassword), mustChangePassword: false });
  },

  async mfaSetup(userId) {
    const user = await repo.findUserById(mainDb, userId);
    if (user.mfaEnabled) throw new BusinessRuleError('Two-step sign-in is already on.', 'MFA_ALREADY_ON');
    const secret = generateSecret();
    await repo.updateUser(mainDb, userId, { mfaSecretEnc: encrypt(secret) });
    const uri = generateURI({ secret, label: user.email, issuer: 'Abacco' });
    return { secret, uri, qr: await QRCode.toDataURL(uri) };
  },

  async mfaEnable(userId, { code }) {
    const user = await repo.findUserById(mainDb, userId);
    if (!user.mfaSecretEnc) throw new BusinessRuleError('Start setup first.', 'MFA_NOT_STARTED');
    const result = await verifyTotp({ secret: decrypt(user.mfaSecretEnc), token: code, epochTolerance: 30 });
    if (!result?.valid) throw new ValidationError({ code: ['The code is not correct.'] });
    const backupCodes = Array.from({ length: 8 }, () => randomToken(6).replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase());
    await repo.updateUser(mainDb, userId, { mfaEnabled: true, backupCodes: backupCodes.map((c) => sha256(c)) });
    return { backupCodes };
  },

  async mfaDisable(userId, { password, code }) {
    const user = await repo.findUserById(mainDb, userId);
    if (!(await verifyPassword(user.passwordHash, password)) || !(await checkTotpOrBackup(user, code))) throw new ValidationError({ code: ['Password or code is not correct.'] });
    await repo.updateUser(mainDb, userId, { mfaEnabled: false, mfaSecretEnc: null, backupCodes: [] });
  },

  /** POS staff switch: a device signed in to the business lets a staff member act with their PIN. */
  async pinLogin(ctx, { userId, pin }) {
    const row = await repo.accessRow(mainDb, userId, ctx.businessId);
    if (!row || !row.isActive || !row.user.isActive || !row.pinHash || !(await verifyPassword(row.pinHash, pin))) throw new AuthError('PIN is not correct.', 'PIN_INVALID');
    return { accessToken: signAccessToken(row.user, { pin: ctx.businessId }), user: publicUser(row.user) };
  },

  async setPin(userId, businessId, { pin, currentPassword }) {
    const user = await repo.findUserById(mainDb, userId);
    if (!(await verifyPassword(user.passwordHash, currentPassword))) throw new ValidationError({ currentPassword: ['Password is not correct.'] });
    const row = await repo.accessRow(mainDb, userId, businessId);
    if (!row) throw new ForbiddenError();
    await mainDb.userBusinessAccess.update({ where: { id: row.id }, data: { pinHash: await hashPassword(pin) } });
  },

  pinUsers: async (ctx) => ({ data: (await repo.usersWithPin(mainDb, ctx.businessId)).map((r) => ({ id: r.userId, name: r.user.name, role: r.role.name })) }),
};
