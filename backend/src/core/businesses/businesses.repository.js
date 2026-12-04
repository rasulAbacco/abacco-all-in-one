export const businessesRepository = {
  /** Stores this user can open (identity table, outside RLS), oldest first. Used by multi-branch. */
  accessibleBusinesses: async (db, userId) => (await db.userBusinessAccess.findMany({
    where: { userId, isActive: true, business: { isActive: true, deletedAt: null } },
    select: { business: { select: { id: true, name: true, type: true, engine: true, accountId: true } } }, orderBy: { createdAt: 'asc' },
  })).map((r) => r.business),
  findWithSettings: (db, id) => db.business.findUnique({ where: { id }, include: { settings: true } }),
  update: (db, id, data) => db.business.update({ where: { id }, data }),
  settings: (db, businessId) => db.businessSetting.findUnique({ where: { businessId } }),
  updateSettings: (db, businessId, data) => db.businessSetting.update({ where: { businessId }, data }),
  upsertModule: (db, { accountId, businessId, moduleKey, enabled }) => db.businessModule.upsert({
    where: { businessId_moduleKey: { businessId, moduleKey } }, update: { enabled, source: 'owner' }, create: { accountId, businessId, moduleKey, enabled, source: 'owner' },
  }),
  subscription: (db, businessId) => db.subscription.findUnique({ where: { businessId }, include: { plan: true } }),
  platformDefinitions: (db) => db.platformDefinition.findMany(),
  engineConfigs: (db) => db.engineConfig.findMany(),
  publicPlans: (db) => db.plan.findMany({ where: { isArchived: false, visibility: 'public' }, orderBy: { sortOrder: 'asc' } }),
  planByKey: (db, key) => db.plan.findUnique({ where: { key } }),
  account: (db, id) => db.account.findUnique({ where: { id } }),
  business: (db, id) => db.business.findUnique({ where: { id } }),
  /** Account-scoped request keys for "add business" (no tenant exists yet, so the account id is the scope). */
  claimRequestKey: (tx, accountId, key, requestHash) => tx.idempotencyKey.create({ data: { businessId: accountId, key: `business.create:${key}`, method: 'POST', path: '/api/v1/businesses', requestHash, expiresAt: new Date(Date.now() + 48 * 3600 * 1000) } }),
  findRequestKey: (db, accountId, key) => db.idempotencyKey.findUnique({ where: { businessId_key: { businessId: accountId, key: `business.create:${key}` } } }),
  completeRequestKey: (tx, id, response) => tx.idempotencyKey.update({ where: { id }, data: { status: 201, response } }),
};
