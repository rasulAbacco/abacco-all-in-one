export const foodSettingsRepository = {
  get: (tx, ctx) => tx.foodSettings.findUnique({ where: { businessId: ctx.businessId } }),
  upsert: (tx, ctx, data) => tx.foodSettings.upsert({ where: { businessId: ctx.businessId }, update: { data }, create: { businessId: ctx.businessId, accountId: ctx.accountId, data } }),
};
