/** Identity tables (no RLS: accessed before a tenant exists). Prisma only. */
export const authRepository = {
  findUserByEmail: (db, email) => db.user.findUnique({ where: { email } }),
  findUserById: (db, id) => db.user.findUnique({ where: { id } }),
  findAccount: (db, id) => db.account.findUnique({ where: { id }, select: { id: true, status: true, name: true } }),
  updateUser: (db, id, data) => db.user.update({ where: { id }, data }),
  logLogin: (db, data) => db.loginHistory.create({ data }),
  createRefresh: (db, data) => db.refreshToken.create({ data }),
  findRefresh: (db, tokenHash) => db.refreshToken.findUnique({ where: { tokenHash } }),
  revokeRefresh: (db, id, replacedBy) => db.refreshToken.update({ where: { id }, data: { revokedAt: new Date(), replacedBy } }),
  revokeFamily: (db, familyId) => db.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } }),
  revokeAllForUser: (db, userId) => db.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  createReset: (db, data) => db.passwordResetToken.create({ data }),
  findReset: (db, tokenHash) => db.passwordResetToken.findUnique({ where: { tokenHash } }),
  useReset: (db, id) => db.passwordResetToken.update({ where: { id }, data: { usedAt: new Date() } }),
  businessesForUser: (db, userId) => db.userBusinessAccess.findMany({
    where: { userId, isActive: true, business: { isActive: true, deletedAt: null } },
    include: { business: { select: { id: true, name: true, type: true, engine: true, currency: true, timezone: true, logoUrl: true } }, role: { select: { key: true, name: true, level: true } } },
    orderBy: { createdAt: 'asc' },
  }),
  accessRow: (db, userId, businessId) => db.userBusinessAccess.findUnique({ where: { userId_businessId: { userId, businessId } }, include: { user: true } }),
  usersWithPin: (db, businessId) => db.userBusinessAccess.findMany({ where: { businessId, isActive: true, pinHash: { not: null }, user: { isActive: true } }, select: { userId: true, user: { select: { name: true } }, role: { select: { name: true } } } }),
};
