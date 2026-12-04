export const menuRepository = {
  menus: (tx, ctx, { activeOnly = false } = {}) => tx.foodMenu.findMany({ where: { businessId: ctx.businessId, ...(activeOnly ? { isActive: true } : {}) }, orderBy: [{ sortOrder: 'asc' }, { startMinute: 'asc' }] }),
  menu: (tx, ctx, id) => tx.foodMenu.findFirst({ where: { id, businessId: ctx.businessId } }),
  menuByName: (tx, ctx, name) => tx.foodMenu.findFirst({ where: { businessId: ctx.businessId, name } }),
  createMenu: (tx, ctx, data) => tx.foodMenu.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateMenu: (tx, ctx, id, data) => tx.foodMenu.update({ where: { id, businessId: ctx.businessId }, data }),
  deleteMenu: (tx, ctx, id) => tx.foodMenu.delete({ where: { id, businessId: ctx.businessId } }),
  categoriesCount: (tx, ctx, ids) => tx.category.count({ where: { businessId: ctx.businessId, id: { in: ids } } }),
  limits: (tx, ctx) => tx.foodItemLimit.findMany({ where: { businessId: ctx.businessId } }),
  limitForUpdate: async (tx, ctx, productId) => {
    await tx.$queryRaw`SELECT id FROM food.food_item_limits WHERE business_id = ${ctx.businessId}::uuid AND product_id = ${productId}::uuid FOR UPDATE`;
    return tx.foodItemLimit.findFirst({ where: { businessId: ctx.businessId, productId } });
  },
  upsertLimit: (tx, ctx, productId, data) => tx.foodItemLimit.upsert({ where: { businessId_productId: { businessId: ctx.businessId, productId } }, update: data, create: { ...data, productId, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateLimit: (tx, ctx, id, data) => tx.foodItemLimit.update({ where: { id }, data }),
  deleteLimit: (tx, ctx, productId) => tx.foodItemLimit.deleteMany({ where: { businessId: ctx.businessId, productId } }),
  product: (tx, ctx, id) => tx.product.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null }, select: { id: true, name: true, isAvailable: true, categoryId: true } }),
  products: (tx, ctx, ids) => tx.product.findMany({ where: { id: { in: ids }, businessId: ctx.businessId }, select: { id: true, name: true, isAvailable: true, categoryId: true } }),
  setAvailable: (tx, ctx, id, isAvailable) => tx.product.update({ where: { id, businessId: ctx.businessId }, data: { isAvailable, version: { increment: 1 } } }),
  unavailable: (tx, ctx) => tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null, isActive: true, isAvailable: false }, select: { id: true, name: true, categoryId: true, updatedAt: true }, orderBy: { name: 'asc' } }),
};
