/** Pub & bar data: happy hours, kegs and bar counts (own tables); reads of products, stock and sales it reports on. */
const scope = (ctx) => ({ accountId: ctx.accountId, businessId: ctx.businessId });
const CONTAINER_SELECT = { id: true, name: true, unit: true, costCents: true, priceCents: true, attributes: true, categoryId: true, lowStockThreshold: true, isActive: true, trackStock: true };

export const barRepository = {
  // Happy hours
  happyHours: (tx, ctx, { activeOnly = false } = {}) => tx.foodHappyHour.findMany({ where: { businessId: ctx.businessId, ...(activeOnly ? { isActive: true } : {}) }, orderBy: [{ startTime: 'asc' }, { name: 'asc' }] }),
  happyHour: (tx, ctx, id) => tx.foodHappyHour.findFirst({ where: { id, businessId: ctx.businessId } }),
  createHappyHour: (tx, ctx, data) => tx.foodHappyHour.create({ data: { ...data, ...scope(ctx), createdById: ctx.userId } }),
  updateHappyHour: (tx, ctx, id, data) => tx.foodHappyHour.update({ where: { id, businessId: ctx.businessId }, data }),
  deleteHappyHour: (tx, ctx, id) => tx.foodHappyHour.delete({ where: { id, businessId: ctx.businessId } }),
  countTargets: async (tx, ctx, productIds, categoryIds) => ({
    products: productIds.length ? await tx.product.count({ where: { businessId: ctx.businessId, id: { in: productIds }, deletedAt: null } }) : 0,
    categories: categoryIds.length ? await tx.category.count({ where: { businessId: ctx.businessId, id: { in: categoryIds } } }) : 0,
  }),

  // Tabs (orders of type TAB): read-only views for the tab rail
  openTabs: (tx, ctx) => tx.order.findMany({
    where: { businessId: ctx.businessId, orderType: 'TAB', status: { in: ['OPEN', 'HELD', 'PARTIALLY_PAID'] } }, orderBy: { createdAt: 'asc' },
    select: { id: true, number: true, status: true, holdLabel: true, customerId: true, customerName: true, totalCents: true, paidCents: true, createdAt: true, updatedAt: true, meta: true, serverId: true, tableId: true, lines: { where: { status: 'ACTIVE' }, select: { quantity: true, sentAt: true, priceNote: true } } },
  }),
  order: (tx, ctx, id) => tx.order.findFirst({ where: { id, businessId: ctx.businessId }, include: { lines: { orderBy: { createdAt: 'asc' } } } }),
  userNames: (tx, ctx, ids) => (ids.length ? tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : []),

  // Bottles and kegs (products stocked in litres with attributes.bar.sizeMl)
  containerProducts: (tx, ctx) => tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null, unit: 'l', attributes: { path: ['bar', 'sizeMl'], gt: 0 } }, select: CONTAINER_SELECT, orderBy: { name: 'asc' } }),
  product: (tx, ctx, id) => tx.product.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null }, select: { ...CONTAINER_SELECT, kind: true } }),
  updateProductAttributes: (tx, ctx, id, attributes) => tx.product.update({ where: { id, businessId: ctx.businessId }, data: { attributes } }),
  levels: (tx, ctx, ids) => (ids.length ? tx.stockLevel.findMany({ where: { businessId: ctx.businessId, productId: { in: ids }, variantKey: '' } }) : []),
  /** Stock movements of these products since `from` (sales, reversals, returns, waste, counts …). */
  movementsSince: (tx, ctx, ids, from, types) => (ids.length ? tx.stockMovement.findMany({ where: { businessId: ctx.businessId, productId: { in: ids }, createdAt: { gte: from }, ...(types ? { type: { in: types } } : {}) }, select: { productId: true, type: true, quantity: true, unitCostCents: true, createdAt: true } }) : []),
  movementsBetween: (tx, ctx, ids, start, end) => (ids.length ? tx.stockMovement.findMany({ where: { businessId: ctx.businessId, productId: { in: ids }, createdAt: { gte: start, lt: end } }, select: { productId: true, type: true, quantity: true, unitCostCents: true } }) : []),

  // Kegs
  kegs: (tx, ctx, { status, take = 100 } = {}) => tx.foodKeg.findMany({ where: { businessId: ctx.businessId, ...(status ? { status } : {}) }, orderBy: { tappedAt: 'desc' }, take }),
  tappedKeg: (tx, ctx, productId) => tx.foodKeg.findFirst({ where: { businessId: ctx.businessId, productId, status: 'TAPPED' }, orderBy: { tappedAt: 'desc' } }),
  keg: (tx, ctx, id) => tx.foodKeg.findFirst({ where: { id, businessId: ctx.businessId } }),
  createKeg: (tx, ctx, data) => tx.foodKeg.create({ data: { ...data, ...scope(ctx), tappedById: ctx.userId } }),
  updateKeg: (tx, ctx, id, data) => tx.foodKeg.update({ where: { id, businessId: ctx.businessId }, data }),

  // Bar counts
  counts: (tx, ctx) => tx.foodBarCount.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'desc' }, take: 50 }),
  count: (tx, ctx, id) => tx.foodBarCount.findFirst({ where: { id, businessId: ctx.businessId } }),
  createCount: (tx, ctx, data) => tx.foodBarCount.create({ data: { ...data, ...scope(ctx), createdById: ctx.userId } }),

  // Happy-hour sales (lines priced by a happy hour) in a period
  happyLines: (tx, ctx, start, end) => tx.orderLine.findMany({
    where: { businessId: ctx.businessId, status: 'ACTIVE', priceNote: { startsWith: 'Happy hour' }, createdAt: { gte: start, lt: end }, order: { status: { in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] } } },
    select: { name: true, quantity: true, unitPriceCents: true, regularPriceCents: true, netCents: true, priceNote: true },
  }),
  /** Recipe lines that pour from these containers (to name the drinks per bottle and work out pour cost). */
  pourRecipes: (tx, ctx, ids) => (ids.length ? tx.foodRecipeLine.findMany({ where: { businessId: ctx.businessId, ingredientProductId: { in: ids } }, select: { ingredientProductId: true, quantity: true, recipe: { select: { productId: true, variantId: true, yieldQty: true } } } }) : []),
  productsWithVariants: (tx, ctx, ids) => (ids.length ? tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: ids }, deletedAt: null }, select: { id: true, name: true, priceCents: true, variants: { select: { id: true, name: true, priceCents: true, isActive: true } } } }) : []),
};
