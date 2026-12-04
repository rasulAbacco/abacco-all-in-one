export const waitlistRepository = {
  list: (tx, ctx, where) => tx.foodWaitlistEntry.findMany({ where: { businessId: ctx.businessId, ...where }, orderBy: { createdAt: 'asc' } }),
  get: (tx, ctx, id) => tx.foodWaitlistEntry.findFirst({ where: { id, businessId: ctx.businessId } }),
  create: (tx, ctx, data) => tx.foodWaitlistEntry.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId } }),
  update: (tx, ctx, id, data) => tx.foodWaitlistEntry.update({ where: { id, businessId: ctx.businessId }, data }),
  table: (tx, ctx, id) => tx.foodTable.findFirst({ where: { id, businessId: ctx.businessId, isActive: true } }),
};
