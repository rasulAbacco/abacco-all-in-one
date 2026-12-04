import { mainDb } from '../../shared/db/mainClient.js';
import { withTenant } from '../../shared/db/transaction.js';
import { hashPassword } from '../../shared/crypto/index.js';
import { BusinessRuleError, ConflictError, ForbiddenError, NotFoundError, PlanLimitError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';
import { authService, invalidateAuthUser } from '../auth/auth.service.js';
import { invalidateTenantContext } from '../businesses/tenantContext.service.js';
import { usersRepository as repo } from './users.repository.js';

/** API shape of one user in this business. Never includes hashes. */
function shape(row) {
  const { passwordHash: _p, mfaSecretEnc: _m, backupCodes: _b, tokenVersion: _t, failedLogins: _f, ...user } = row.user;
  const locked = !!(user.lockedUntil && new Date(user.lockedUntil) > new Date());
  return { ...user, accessId: row.id, role: row.role, accessActive: row.isActive, hasPin: !!row.pinHash, locked, canSignIn: row.isActive && user.isActive };
}

/** Admins may only manage roles below their own level; nobody manages themselves or the owner. */
function assertCanManage(ctx, target, newRole) {
  if (target.user.id === ctx.userId) throw new ForbiddenError('You cannot change your own access.', 'SELF_MANAGE');
  if (target.user.isOwner) throw new ForbiddenError('The Super Admin cannot be changed here.', 'OWNER_PROTECTED');
  if (ctx.role.level < 90 && target.role.level >= ctx.role.level) throw new ForbiddenError('You can only manage roles below your own.', 'ROLE_LEVEL');
  if (newRole && ctx.role.level < 90 && newRole.level >= ctx.role.level) throw new ForbiddenError('You can only assign roles below your own.', 'ROLE_LEVEL');
}

async function loadTarget(ctx, userId) {
  const target = await repo.access(mainDb, userId, ctx.businessId);
  if (!target || target.user.accountId !== ctx.accountId) throw new NotFoundError('User');
  return target;
}

const reload = async (ctx, userId) => ({ data: shape(await repo.access(mainDb, userId, ctx.businessId)) });

/**
 * Turns sign-in on or off for this business. Turning it off ends the user's sessions; if they have no other
 * active business they cannot sign in at all. Turning it on counts against the plan's user limit.
 */
async function applyStatus(tx, ctx, target, isActive) {
  if (isActive) {
    await repo.updateAccess(tx, target.id, { isActive: true });
    if (!target.user.isActive) await repo.updateUser(tx, target.user.id, { isActive: true });
    return;
  }
  await repo.updateAccess(tx, target.id, { isActive: false });
  const others = await repo.countOtherActiveAccess(tx, target.user.id, ctx.businessId);
  await repo.updateUser(tx, target.user.id, { tokenVersion: target.user.tokenVersion + 1, ...(others === 0 ? { isActive: false } : {}) });
}

async function assertSeatFor(ctx, target) {
  if (target.isActive && target.user.isActive) return;
  const active = await repo.countActive(mainDb, ctx.businessId);
  if (active >= ctx.plan.limits.maxUsers) throw new PlanLimitError(`Your plan allows ${ctx.plan.limits.maxUsers} users. Upgrade or turn someone else off first.`, 'USER_LIMIT');
}

export const usersService = {
  list: async (ctx) => ({ data: (await repo.listForBusiness(mainDb, ctx.businessId)).map(shape) }),

  async create(ctx, input) {
    const role = await repo.role(mainDb, input.roleId);
    if (!role || role.accountId !== ctx.accountId || (role.businessId && role.businessId !== ctx.businessId)) throw new NotFoundError('Role');
    if (role.key === 'OWNER') throw new ForbiddenError('There is only one Super Admin.', 'OWNER_PROTECTED');
    if (ctx.role.level < 90 && role.level >= ctx.role.level) throw new ForbiddenError('You can only assign roles below your own.', 'ROLE_LEVEL');
    const active = await repo.countActive(mainDb, ctx.businessId);
    if (active >= ctx.plan.limits.maxUsers) throw new PlanLimitError(`Your plan allows ${ctx.plan.limits.maxUsers} users. Upgrade to add more.`, 'USER_LIMIT');
    if (await repo.findByEmail(mainDb, input.email)) throw new ConflictError('A user with this email already exists.', 'EMAIL_TAKEN');
    const user = await mainDb.$transaction(async (tx) => {
      const u = await repo.createUser(tx, { accountId: ctx.accountId, name: input.name, email: input.email, phone: input.phone, username: input.username, passwordHash: await hashPassword(input.password), mustChangePassword: input.mustChangePassword, createdById: ctx.userId });
      await repo.createAccess(tx, { accountId: ctx.accountId, businessId: ctx.businessId, userId: u.id, roleId: role.id, pinHash: input.pin ? await hashPassword(input.pin) : null });
      return u;
    });
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'user.created', { entity: 'user', entityId: user.id, after: { name: user.name, email: user.email, role: role.key } }));
    return reload(ctx, user.id);
  },

  /** Edit profile (name, email, phone), role and POS PIN. */
  async update(ctx, userId, input) {
    const target = await loadTarget(ctx, userId);
    const newRole = input.roleId ? await repo.role(mainDb, input.roleId) : null;
    if (input.roleId && (!newRole || newRole.accountId !== ctx.accountId || (newRole.businessId && newRole.businessId !== ctx.businessId) || newRole.key === 'OWNER')) throw new NotFoundError('Role');
    assertCanManage(ctx, target, newRole);
    const emailChanged = input.email && input.email !== target.user.email;
    if (emailChanged) {
      const other = await repo.findByEmail(mainDb, input.email);
      if (other && other.id !== userId) throw new ConflictError('A user with this email already exists.', 'EMAIL_TAKEN');
    }
    if (input.isActive === true) await assertSeatFor(ctx, target);

    await mainDb.$transaction(async (tx) => {
      const userData = {};
      if (input.name) userData.name = input.name;
      if (input.phone !== undefined) userData.phone = input.phone || null;
      if (emailChanged) userData.email = input.email;
      if (Object.keys(userData).length) await repo.updateUser(tx, userId, userData);
      const accessData = {};
      if (newRole) accessData.roleId = newRole.id;
      if (input.pin !== undefined) accessData.pinHash = input.pin ? await hashPassword(input.pin) : null;
      if (Object.keys(accessData).length) await repo.updateAccess(tx, target.id, accessData);
      if (input.isActive !== undefined && input.isActive !== (target.isActive && target.user.isActive)) await applyStatus(tx, ctx, target, input.isActive);
    });

    const after = { name: input.name, email: emailChanged ? input.email : undefined, phone: input.phone, role: newRole?.key, isActive: input.isActive, pin: input.pin === undefined ? undefined : input.pin ? 'changed' : 'removed' };
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, input.isActive === false ? 'user.deactivated' : 'user.updated', {
      entity: 'user', entityId: userId,
      before: { name: target.user.name, email: target.user.email, phone: target.user.phone, role: target.role.key, isActive: target.isActive },
      after: Object.fromEntries(Object.entries(after).filter(([, v]) => v !== undefined)),
      meta: input.pin !== undefined ? { posPin: input.pin ? 'changed' : 'removed' } : undefined,
    }));
    invalidateTenantContext();
    invalidateAuthUser(userId);
    return reload(ctx, userId);
  },

  /** Enable or disable sign-in for this business. */
  async setStatus(ctx, userId, { isActive }) {
    const target = await loadTarget(ctx, userId);
    assertCanManage(ctx, target);
    if (isActive) await assertSeatFor(ctx, target);
    await mainDb.$transaction((tx) => applyStatus(tx, ctx, target, isActive));
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, isActive ? 'user.activated' : 'user.deactivated', { entity: 'user', entityId: userId, before: { isActive: target.isActive }, after: { isActive } }));
    invalidateTenantContext();
    invalidateAuthUser(userId);
    return reload(ctx, userId);
  },

  /** Set a new password for the user and end their sessions. By default they must change it at next sign-in. */
  async resetPassword(ctx, userId, { password, mustChangePassword = true }) {
    const target = await loadTarget(ctx, userId);
    assertCanManage(ctx, target);
    await repo.updateUser(mainDb, userId, { passwordHash: await hashPassword(password), mustChangePassword, tokenVersion: target.user.tokenVersion + 1, failedLogins: 0, lockedUntil: null });
    invalidateAuthUser(userId);
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'user.password_reset', { entity: 'user', entityId: userId, meta: { mustChangePassword } }));
    return reload(ctx, userId);
  },

  /** Clear a lockout after too many failed sign-ins. */
  async unlock(ctx, userId) {
    const target = await loadTarget(ctx, userId);
    assertCanManage(ctx, target);
    await repo.updateUser(mainDb, userId, { failedLogins: 0, lockedUntil: null });
    invalidateAuthUser(userId);
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'user.unlocked', { entity: 'user', entityId: userId }));
    return reload(ctx, userId);
  },

  /** End every session of the user on every device (they sign in again with their password). */
  async signOutEverywhere(ctx, userId) {
    const target = await loadTarget(ctx, userId);
    assertCanManage(ctx, target);
    await authService.logoutAll(userId);
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'user.signed_out', { entity: 'user', entityId: userId }));
    return reload(ctx, userId);
  },

  /** Give an existing user access to another business of the same account (Super Admin only). */
  async grantAccess(ctx, userId, { businessId, roleKey }) {
    if (ctx.role.level < 90) throw new ForbiddenError('Only the Super Admin can assign businesses.');
    const user = await mainDb.user.findUnique({ where: { id: userId } });
    const business = await mainDb.business.findUnique({ where: { id: businessId } });
    if (!user || user.accountId !== ctx.accountId || !business || business.accountId !== ctx.accountId) throw new NotFoundError('User or business');
    const role = await repo.roleByKey(mainDb, ctx.accountId, businessId, roleKey);
    if (!role || role.key === 'OWNER') throw new BusinessRuleError('That role does not exist for this business.', 'ROLE_MISSING');
    const existing = await repo.access(mainDb, userId, businessId);
    if (existing) await repo.updateAccess(mainDb, existing.id, { roleId: role.id, isActive: true });
    else await repo.createAccess(mainDb, { accountId: ctx.accountId, businessId, userId, roleId: role.id });
    if (!user.isActive) await repo.updateUser(mainDb, userId, { isActive: true });
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'user.access_granted', { entity: 'user', entityId: userId, after: { businessId, role: role.key } }));
    invalidateTenantContext();
    invalidateAuthUser(userId);
    return { data: { ok: true } };
  },
};
