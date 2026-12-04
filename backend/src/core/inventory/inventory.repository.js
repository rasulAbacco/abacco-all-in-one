import { cursorArgs, paginate } from '../../shared/utils/pagination.js';

export const inventoryRepository = {
  /** Locks the stock row (creates it if missing) so concurrent sales serialise per product. */
  async lockLevel(tx, ctx, productId, variantKey) {
    await tx.$executeRaw`INSERT INTO core.stock_levels (id, account_id, business_id, product_id, variant_key, quantity, avg_cost_cents, updated_at)
      VALUES (gen_random_uuid(), ${ctx.accountId}::uuid, ${ctx.businessId}::uuid, ${productId}::uuid, ${variantKey}, 0, 0, now())
      ON CONFLICT (business_id, product_id, variant_key) DO NOTHING`;
    const rows = await tx.$queryRaw`SELECT id, quantity, avg_cost_cents FROM core.stock_levels WHERE business_id = ${ctx.businessId}::uuid AND product_id = ${productId}::uuid AND variant_key = ${variantKey} FOR UPDATE`;
    return { id: rows[0].id, quantity: Number(rows[0].quantity), avgCostCents: Number(rows[0].avg_cost_cents) };
  },
  setLevel: (tx, id, quantity, avgCostCents) => tx.stockLevel.update({ where: { id }, data: { quantity, avgCostCents } }),
  createMovement: (tx, ctx, data) => tx.stockMovement.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  async movements(tx, ctx, { limit, cursor, productId, type }) {
    const rows = await tx.stockMovement.findMany({ where: { businessId: ctx.businessId, ...(productId ? { productId } : {}), ...(type ? { type } : {}) }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }) });
    return paginate(rows, limit);
  },
  movementsForRefs: (tx, ctx, refType, refIds) => tx.stockMovement.findMany({ where: { businessId: ctx.businessId, refType, refId: { in: refIds } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
  levels: (tx, ctx) => tx.$queryRaw`
    SELECT p.id AS "productId", p.name, p.sku, p.barcode, p.unit, p.kind, p.image_url AS "imageUrl", p.cost_cents AS "costCents", p.price_cents AS "priceCents",
           p.low_stock_threshold AS "lowStockThreshold", p.reorder_qty AS "reorderQty", c.name AS "categoryName",
           COALESCE(SUM(s.quantity), 0) AS quantity, COALESCE(MAX(s.avg_cost_cents), 0) AS "avgCostCents"
    FROM core.products p
    LEFT JOIN core.stock_levels s ON s.product_id = p.id AND s.business_id = p.business_id
    LEFT JOIN core.categories c ON c.id = p.category_id
    WHERE p.business_id = ${ctx.businessId}::uuid AND p.deleted_at IS NULL AND p.track_stock = true AND p.kind <> 'SERVICE'
    GROUP BY p.id, c.name ORDER BY p.name`,
  batches: (tx, ctx, productId) => tx.batch.findMany({ where: { businessId: ctx.businessId, ...(productId ? { productId } : {}), remainingQty: { gt: 0 } }, orderBy: [{ expiresAt: 'asc' }, { createdAt: 'asc' }] }),
  createBatch: (tx, ctx, data) => tx.batch.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateBatch: (tx, id, data) => tx.batch.update({ where: { id }, data }),
  product: (tx, ctx, id) => tx.product.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null }, select: { id: true, name: true, trackStock: true, lowStockThreshold: true, costCents: true, kind: true } }),
  createCount: (tx, ctx, data) => tx.stockCount.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  count: (tx, ctx, id) => tx.stockCount.findFirst({ where: { id, businessId: ctx.businessId }, include: { lines: true } }),
  counts: (tx, ctx) => tx.stockCount.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'desc' }, take: 50, include: { _count: { select: { lines: true } } } }),
  addCountLine: (tx, ctx, data) => tx.stockCountLine.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateCount: (tx, id, data) => tx.stockCount.update({ where: { id }, data }),
};
