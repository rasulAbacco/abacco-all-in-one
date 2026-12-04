export const recipesRepository = {
  all: (tx, ctx) => tx.foodRecipe.findMany({ where: { businessId: ctx.businessId }, include: { lines: true } }),
  forProducts: (tx, ctx, productIds) => tx.foodRecipe.findMany({ where: { businessId: ctx.businessId, productId: { in: productIds } }, include: { lines: true } }),
  find: (tx, ctx, productId, variantId) => tx.foodRecipe.findFirst({ where: { businessId: ctx.businessId, productId, variantId: variantId || null }, include: { lines: true } }),
  create: (tx, ctx, data, lines) => tx.foodRecipe.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, lines: { create: lines.map((l) => ({ ...l, accountId: ctx.accountId, businessId: ctx.businessId })) } }, include: { lines: true } }),
  replace: async (tx, ctx, id, data, lines) => {
    await tx.foodRecipeLine.deleteMany({ where: { recipeId: id, businessId: ctx.businessId } });
    return tx.foodRecipe.update({ where: { id }, data: { ...data, lines: { create: lines.map((l) => ({ ...l, accountId: ctx.accountId, businessId: ctx.businessId })) } }, include: { lines: true } });
  },
  products: (tx, ctx, ids) => tx.product.findMany({ where: { id: { in: ids }, businessId: ctx.businessId }, select: { id: true, name: true, costCents: true, priceCents: true, unit: true, trackStock: true, kind: true } }),
  product: (tx, ctx, id) => tx.product.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null } }),
  countProducts: (tx, ctx, ids) => tx.product.count({ where: { businessId: ctx.businessId, id: { in: ids }, deletedAt: null } }),
  setProductCost: (tx, ctx, id, costCents) => tx.product.update({ where: { id, businessId: ctx.businessId }, data: { costCents } }),
  levels: (tx, ctx, ids) => tx.stockLevel.findMany({ where: { businessId: ctx.businessId, productId: { in: ids }, variantKey: '' } }),
};
