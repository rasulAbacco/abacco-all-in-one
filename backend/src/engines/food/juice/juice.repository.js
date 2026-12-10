/**
 * Juice center reads: produce (ingredients with attributes.produce) and its stock batches, recipe lines that use
 * it, combos (BUNDLE items with attributes.combo) and the sales / waste it reports on. Writes go through the
 * public services of catalog, inventory and waste.
 */
const PAID = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const PRODUCE_SELECT = { id: true, name: true, unit: true, costCents: true, attributes: true, lowStockThreshold: true, reorderQty: true, isActive: true, categoryId: true };

export const juiceRepository = {
  produceProducts: (tx, ctx) => tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null, attributes: { path: ['produce', 'shelfLifeDays'], gt: 0 } }, select: PRODUCE_SELECT, orderBy: { name: 'asc' } }),
  product: (tx, ctx, id) => tx.product.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null }, select: { ...PRODUCE_SELECT, kind: true, trackStock: true, priceCents: true, version: true } }),
  levels: (tx, ctx, ids) => (ids.length ? tx.stockLevel.findMany({ where: { businessId: ctx.businessId, productId: { in: ids }, variantKey: '' } }) : []),
  /** Batches with stock left, first-expiring first. */
  openBatches: (tx, ctx, ids) => (ids.length ? tx.batch.findMany({ where: { businessId: ctx.businessId, productId: { in: ids }, remainingQty: { gt: 0 } }, orderBy: [{ expiresAt: 'asc' }, { createdAt: 'asc' }] }) : []),
  /** Batches past use-by (expiresAt before `today`) with stock left; any food item kept in batches (produce, bottles). */
  expiredBatches: (tx, ctx, today, ids) => tx.batch.findMany({ where: { businessId: ctx.businessId, remainingQty: { gt: 0 }, expiresAt: { lt: new Date(`${today}T00:00:00Z`) }, ...(ids ? { productId: { in: ids } } : {}) }, orderBy: { expiresAt: 'asc' } }),
  /** Stocked items made in production runs (cold-pressed bottles) with batches left. */
  productionBatches: (tx, ctx) => tx.batch.findMany({ where: { businessId: ctx.businessId, origin: 'production', remainingQty: { gt: 0 } }, orderBy: [{ expiresAt: 'asc' }, { createdAt: 'asc' }] }),
  names: (tx, ctx, ids) => (ids.length ? tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: ids } }, select: { id: true, name: true, unit: true, kind: true, priceCents: true, costCents: true } }) : []),
  movementsBetween: (tx, ctx, ids, start, end) => (ids.length ? tx.stockMovement.findMany({ where: { businessId: ctx.businessId, productId: { in: ids }, createdAt: { gte: start, lt: end } }, select: { productId: true, type: true, quantity: true, unitCostCents: true } }) : []),
  /** Recipe lines that use these ingredients (which juices each fruit goes into). */
  recipeLinesFor: (tx, ctx, ids) => (ids.length ? tx.foodRecipeLine.findMany({ where: { businessId: ctx.businessId, ingredientProductId: { in: ids } }, select: { ingredientProductId: true, quantity: true, recipe: { select: { productId: true, variantId: true, yieldQty: true } } } }) : []),

  // Combos
  bundleProducts: (tx, ctx) => tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null, kind: 'BUNDLE' }, select: { id: true, name: true, priceCents: true, categoryId: true, description: true, isActive: true, isAvailable: true, attributes: true, version: true }, orderBy: { name: 'asc' } }),
  /** Items (with sizes) that can be offered in a combo. */
  sellables: (tx, ctx, ids) => (ids.length ? tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: ids }, deletedAt: null }, select: { id: true, name: true, kind: true, priceCents: true, isActive: true, variants: { select: { id: true, name: true, priceCents: true, isActive: true } } } }) : []),
  modifierGroups: (tx, ctx, ids) => (ids.length ? tx.modifierGroup.findMany({ where: { businessId: ctx.businessId, id: { in: ids } }, include: { modifiers: { orderBy: { sortOrder: 'asc' } } } }) : []),

  // Sales and waste in a period
  paidLines: (tx, ctx, start, end, where = {}) => tx.orderLine.findMany({
    where: { businessId: ctx.businessId, status: 'ACTIVE', order: { status: { in: PAID }, closedAt: { gte: start, lt: end } }, ...where },
    select: { productId: true, variantId: true, name: true, quantity: true, unitPriceCents: true, modifiers: true, netCents: true, totalCents: true },
  }),
  variants: (tx, ctx, ids) => (ids.length ? tx.productVariant.findMany({ where: { businessId: ctx.businessId, id: { in: ids } }, select: { id: true, name: true, productId: true, priceCents: true } }) : []),
  wasteLogs: (tx, ctx, start, end) => tx.foodWasteLog.findMany({ where: { businessId: ctx.businessId, createdAt: { gte: start, lt: end } }, select: { productId: true, quantity: true, kind: true, costCents: true, batchId: true } }),
};
