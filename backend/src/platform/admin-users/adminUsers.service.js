import { mainDb } from '../../shared/db/mainClient.js';
import { withSystem } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { hashPassword } from '../../shared/crypto/index.js';
import { invalidatePlatformAdmin } from '../shared/platformAuth.middleware.js';
import { platformAudit } from '../shared/platformAudit.js';

const select = { id: true, email: true, name: true, role: true, permissions: true, mfaEnabled: true, isActive: true, lastLoginAt: true, createdAt: true, lockedUntil: true };

export const adminUsersService = {
  list: async () => ({ data: await mainDb.platformUser.findMany({ select, orderBy: { createdAt: 'asc' } }) }),
  create: (req, { password, ...input }) => withSystem(async (tx) => {
    if (await tx.platformUser.findUnique({ where: { email: input.email } })) throw new ConflictError('An admin with this email exists.', 'EMAIL_TAKEN');
    const u = await tx.platformUser.create({ data: { ...input, passwordHash: await hashPassword(password) }, select });
    await platformAudit(tx, req, 'admin.created', { targetType: 'platform_user', targetId: u.id, details: { email: u.email, role: u.role } });
    return { data: u };
  }),
  update: (req, id, input) => withSystem(async (tx) => {
    const u = await tx.platformUser.findUnique({ where: { id } });
    if (!u) throw new NotFoundError('Admin user');
    if (id === req.admin.id && (input.isActive === false || (input.role && input.role !== u.role))) throw new BusinessRuleError('You cannot deactivate yourself or change your own role.', 'SELF_CHANGE');
    if (u.role === 'SUPER_ADMIN' && (input.isActive === false || (input.role && input.role !== 'SUPER_ADMIN'))) {
      const supers = await tx.platformUser.count({ where: { role: 'SUPER_ADMIN', isActive: true } });
      if (supers <= 1) throw new BusinessRuleError('Keep at least one active super admin.', 'LAST_SUPER_ADMIN');
    }
    const data = { ...input };
    if (input.unlock) { delete data.unlock; Object.assign(data, { failedLogins: 0, lockedUntil: null }); }
    if (input.resetMfa) { delete data.resetMfa; Object.assign(data, { mfaEnabled: false, mfaSecretEnc: null }); }
    const out = await tx.platformUser.update({ where: { id }, data, select });
    if (input.isActive === false || input.resetMfa || input.role) await tx.platformSession.updateMany({ where: { platformUserId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    invalidatePlatformAdmin(id);
    await platformAudit(tx, req, 'admin.updated', { targetType: 'platform_user', targetId: id, details: { before: { role: u.role, isActive: u.isActive }, after: input } });
    return { data: out };
  }),
  resetPassword: (req, id, { password }) => withSystem(async (tx) => {
    if (!(await tx.platformUser.findUnique({ where: { id } }))) throw new NotFoundError('Admin user');
    await tx.platformUser.update({ where: { id }, data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null } });
    await tx.platformSession.updateMany({ where: { platformUserId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await platformAudit(tx, req, 'admin.password_reset', { targetType: 'platform_user', targetId: id });
    return { data: { reset: true } };
  }),
};
