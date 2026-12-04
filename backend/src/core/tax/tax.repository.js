export const taxRepository = {
  rates: (tx, ctx) => tx.taxRate.findMany({ where: { businessId: ctx.businessId }, orderBy: { code: 'asc' } }),
  createRate: (tx, ctx, data) => tx.taxRate.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateRate: (tx, ctx, id, data) => tx.taxRate.update({ where: { id, businessId: ctx.businessId }, data }),
  groups: (tx, ctx) => tx.taxGroup.findMany({ where: { businessId: ctx.businessId }, include: { rates: { include: { rate: true } } }, orderBy: { name: 'asc' } }),
  group: (tx, ctx, id) => tx.taxGroup.findFirst({ where: { id, businessId: ctx.businessId }, include: { rates: { include: { rate: true } } } }),
  createGroup: (tx, ctx, data) => tx.taxGroup.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateGroup: (tx, ctx, id, data) => tx.taxGroup.update({ where: { id, businessId: ctx.businessId }, data }),
  clearDefault: (tx, ctx) => tx.taxGroup.updateMany({ where: { businessId: ctx.businessId }, data: { isDefault: false } }),
  setGroupRates: async (tx, ctx, groupId, rateIds) => {
    await tx.taxGroupRate.deleteMany({ where: { groupId, businessId: ctx.businessId } });
    for (const rateId of rateIds) await tx.taxGroupRate.create({ data: { groupId, rateId, accountId: ctx.accountId, businessId: ctx.businessId } });
  },
};
