import { cursorArgs, paginate } from '../../shared/utils/pagination.js';

const scope = (ctx, extra = {}) => ({ businessId: ctx.businessId, ...extra });

export const purchasingRepository = {
  async list(tx, ctx, { limit, cursor, status, supplierId, q }) {
    const statuses = status ? status.split(',') : null;
    const where = scope(ctx, {
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(supplierId ? { supplierId } : {}),
      ...(q ? { OR: [{ number: { contains: q, mode: 'insensitive' } }, { reference: { contains: q, mode: 'insensitive' } }, { supplier: { name: { contains: q, mode: 'insensitive' } } }] } : {}),
    });
    const rows = await tx.purchaseOrder.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { supplier: { select: { id: true, name: true, phone: true } }, lines: { select: { quantity: true, receivedQty: true } }, _count: { select: { lines: true, receipts: true } } }, ...cursorArgs({ limit, cursor }) });
    return paginate(rows, limit);
  },
  statusCounts: (tx, ctx) => tx.purchaseOrder.groupBy({ by: ['status'], where: scope(ctx), _count: { _all: true }, _sum: { totalCents: true } }),
  get: (tx, ctx, id) => tx.purchaseOrder.findFirst({ where: scope(ctx, { id }), include: { supplier: true, lines: { orderBy: { id: 'asc' } }, receipts: { orderBy: { createdAt: 'asc' }, include: { lines: true } } } }),
  /** Row lock so two people receiving the same PO at once can't over-receive it. */
  lock: (tx, ctx, id) => tx.$queryRaw`SELECT id FROM core.purchase_orders WHERE id = ${id}::uuid AND business_id = ${ctx.businessId}::uuid FOR UPDATE`,
  create: (tx, ctx, data) => tx.purchaseOrder.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  update: (tx, ctx, id, data) => tx.purchaseOrder.update({ where: { id, businessId: ctx.businessId }, data }),
  replaceLines: async (tx, ctx, poId, lines) => {
    await tx.poLine.deleteMany({ where: scope(ctx, { poId }) });
    for (const l of lines) await tx.poLine.create({ data: { ...l, poId, accountId: ctx.accountId, businessId: ctx.businessId } });
  },
  addReceived: (tx, ctx, id, quantity) => tx.poLine.updateMany({ where: scope(ctx, { id }), data: { receivedQty: { increment: quantity } } }),
  /** Where each item last came from (a PO line or a delivery without PO), with that cost: the default supplier when reordering. */
  lastSources: (tx, ctx, productIds) => (productIds.length ? tx.$queryRaw`
    SELECT DISTINCT ON (x.product_id) x.product_id AS "productId", x.supplier_id AS "supplierId", s.name AS "supplierName", x.unit_cost_cents::bigint AS "unitCostCents"
    FROM (
      SELECT pl.product_id, po.supplier_id, pl.unit_cost_cents, po.created_at AS at FROM core.po_lines pl JOIN core.purchase_orders po ON po.id = pl.po_id
       WHERE pl.business_id = ${ctx.businessId}::uuid AND po.status <> 'cancelled' AND pl.product_id = ANY(${productIds}::uuid[])
      UNION ALL
      SELECT rl.product_id, gr.supplier_id, rl.unit_cost_cents, gr.created_at FROM core.receipt_lines rl JOIN core.goods_receipts gr ON gr.id = rl.receipt_id
       WHERE rl.business_id = ${ctx.businessId}::uuid AND rl.product_id = ANY(${productIds}::uuid[])
    ) x JOIN core.suppliers s ON s.id = x.supplier_id AND s.is_active = true AND s.deleted_at IS NULL
    ORDER BY x.product_id, x.at DESC` : []),
  /** Quantities already on order (open POs) per item, so a reorder does not double up. */
  onOrder: (tx, ctx, productIds) => (productIds.length ? tx.$queryRaw`
    SELECT pl.product_id AS "productId", SUM(pl.quantity - pl.received_qty)::float AS quantity
    FROM core.po_lines pl JOIN core.purchase_orders po ON po.id = pl.po_id
    WHERE pl.business_id = ${ctx.businessId}::uuid AND po.status IN ('draft', 'submitted', 'approved', 'ordered', 'partial') AND pl.product_id = ANY(${productIds}::uuid[])
    GROUP BY pl.product_id` : []),
  products: (tx, ctx, ids) => tx.product.findMany({ where: { id: { in: ids }, businessId: ctx.businessId, deletedAt: null }, select: { id: true, name: true, unit: true, kind: true } }),
  createReceipt: (tx, ctx, data) => tx.goodsReceipt.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  addReceiptLine: (tx, ctx, data) => tx.receiptLine.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  receipts: (tx, ctx) => tx.goodsReceipt.findMany({ where: scope(ctx), orderBy: { createdAt: 'desc' }, take: 100, include: { lines: true } }),
  updateProductCost: (tx, ctx, id, costCents) => tx.product.update({ where: { id, businessId: ctx.businessId }, data: { costCents } }),
};
