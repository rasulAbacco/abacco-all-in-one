import { withTenant } from '../../../shared/db/transaction.js';
import { NotFoundError } from '../../../shared/errors/index.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { applyStockMovement } from '../../../core/inventory/inventory.service.js';

/** Produce receiving (grade/origin, by weight) and spoilage/shrink for fruit & vegetable stores. */
export const produceService = {
  receive: (ctx, { productId, quantity, costCents, grade, origin, supplierId }) => withTenant(ctx, async (tx) => {
    const p = await tx.product.findFirst({ where: { id: productId, businessId: ctx.businessId, deletedAt: null } });
    if (!p) throw new NotFoundError('Product');
    const unitCost = quantity ? Math.round(costCents / quantity) : 0;
    const batch = await tx.batch.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId, lotNumber: `${new Date().toISOString().slice(0, 10)}-${grade || 'A'}`, receivedQty: quantity, remainingQty: quantity, costCents: unitCost, origin, supplierId } });
    await applyStockMovement(tx, ctx, { productId, quantity, type: 'receipt', reason: `Produce ${grade || ''} ${origin || ''}`.trim(), refType: 'produce', unitCostCents: unitCost, batchId: batch.id });
    return { data: await tx.retailProduceLog.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId, kind: 'receive', quantity, grade, origin, costCents, userId: ctx.userId } }) };
  }),
  spoil: (ctx, { productId, quantity, reason }) => withTenant(ctx, async (tx) => {
    const p = await tx.product.findFirst({ where: { id: productId, businessId: ctx.businessId, deletedAt: null } });
    if (!p) throw new NotFoundError('Product');
    const res = await applyStockMovement(tx, ctx, { productId, quantity: -quantity, type: 'waste', reason: `Spoilage: ${reason}`, refType: 'produce' });
    const cost = Math.round(quantity * (res?.avgCostCents ?? p.costCents));
    return { data: await tx.retailProduceLog.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId, kind: 'spoilage', quantity, reason, costCents: cost, userId: ctx.userId } }) };
  }),
  /** Shrink report: received vs spoiled per product for the range. */
  report: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const rows = await tx.retailProduceLog.groupBy({ by: ['productId', 'kind'], where: { businessId: ctx.businessId, createdAt: { gte: start, lt: end } }, _sum: { quantity: true, costCents: true } });
    const names = new Map((await tx.product.findMany({ where: { id: { in: rows.map((r) => r.productId) } }, select: { id: true, name: true, unit: true } })).map((p) => [p.id, p]));
    const by = {};
    for (const r of rows) {
      by[r.productId] ||= { productId: r.productId, name: names.get(r.productId)?.name, unit: names.get(r.productId)?.unit, receivedQty: 0, receivedCostCents: 0, spoiledQty: 0, spoiledCostCents: 0 };
      if (r.kind === 'receive') { by[r.productId].receivedQty += Number(r._sum.quantity); by[r.productId].receivedCostCents += Number(r._sum.costCents); } else { by[r.productId].spoiledQty += Number(r._sum.quantity); by[r.productId].spoiledCostCents += Number(r._sum.costCents); }
    }
    const list = Object.values(by).map((x) => ({ ...x, shrinkPercent: x.receivedQty ? Math.round((x.spoiledQty / x.receivedQty) * 10000) / 100 : null }));
    return { data: { rows: list, spoiledCostCents: list.reduce((s, x) => s + x.spoiledCostCents, 0) } };
  }),
  logs: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.retailProduceLog.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'desc' }, take: 200 }) })),
};
