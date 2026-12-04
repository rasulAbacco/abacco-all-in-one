const USER_FIELDS = { id: true, name: true, email: true, phone: true, username: true, isActive: true, isOwner: true, lastLoginAt: true, mfaEnabled: true, mustChangePassword: true, lockedUntil: true, createdAt: true };

export const usersRepository = {
  listForBusiness: (db, businessId) => db.userBusinessAccess.findMany({
    where: { businessId }, orderBy: { createdAt: 'asc' },
    include: { user: { select: USER_FIELDS }, role: { select: { id: true, key: true, name: true, level: true } } },
  }),
  access: (db, userId, businessId) => db.userBusinessAccess.findUnique({ where: { userId_businessId: { userId, businessId } }, include: { user: true, role: true } }),
  countActive: (db, businessId) => db.userBusinessAccess.count({ where: { businessId, isActive: true, user: { isActive: true } } }),
  /** Active access rows the user has in other businesses of the account (decides whether disabling here blocks sign-in entirely). */
  countOtherActiveAccess: (db, userId, businessId) => db.userBusinessAccess.count({ where: { userId, isActive: true, businessId: { not: businessId } } }),
  role: (db, id) => db.role.findUnique({ where: { id } }),
  roleByKey: (db, accountId, businessId, key) => db.role.findFirst({ where: { accountId, businessId, key } }),
  findByEmail: (db, email) => db.user.findUnique({ where: { email } }),
  createUser: (db, data) => db.user.create({ data }),
  updateUser: (db, id, data) => db.user.update({ where: { id }, data }),
  createAccess: (db, data) => db.userBusinessAccess.create({ data }),
  updateAccess: (db, id, data) => db.userBusinessAccess.update({ where: { id }, data }),
};
