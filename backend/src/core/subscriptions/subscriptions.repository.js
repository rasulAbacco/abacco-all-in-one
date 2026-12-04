export const subscriptionsRepository = {
  findByBusiness: (db, businessId) => db.subscription.findUnique({ where: { businessId }, include: { plan: true } }),
  events: (db, subscriptionId) => db.subscriptionEvent.findMany({ where: { subscriptionId }, orderBy: { createdAt: 'desc' }, take: 50 }),
  invoices: (db, accountId) => db.platformInvoice.findMany({ where: { accountId }, orderBy: { createdAt: 'desc' }, take: 50 }),
  publicPlans: (db) => db.plan.findMany({ where: { isArchived: false, visibility: 'public' }, orderBy: { sortOrder: 'asc' } }),
  planByKey: (db, key) => db.plan.findUnique({ where: { key } }),
  business: (db, id) => db.business.findUnique({ where: { id }, select: { id: true, accountId: true, name: true, type: true, engine: true, currency: true } }),
  userEmail: async (db, userId) => (await db.user.findUnique({ where: { id: userId }, select: { email: true } }))?.email ?? null,
  /** Serialises activation of one subscription (webhook and owner confirm can race). */
  lock: (tx, subscriptionId) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`subscription:${subscriptionId}`}))`,
  invoiceByRefs: (db, subscriptionId, refs) => db.platformInvoice.findFirst({ where: { subscriptionId, externalRef: { in: refs.filter(Boolean) } } }),
  createInvoice: (tx, data) => tx.platformInvoice.create({ data }),
  update: (tx, id, data) => tx.subscription.update({ where: { id }, data, include: { plan: true } }),
  addEvent: (tx, data) => tx.subscriptionEvent.create({ data }),
};
