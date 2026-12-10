import { withTenant } from '../../../shared/db/transaction.js';
import { NotFoundError } from '../../../shared/errors/index.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { applyStockMovement, consumeBatches } from '../../../core/inventory/inventory.service.js';
import { saleComponents } from '../recipes/recipes.service.js';
import { WASTE_KINDS } from '../juice/juice.rules.js';

/**
 * Public helper: log waste inside an existing transaction. Takes the item out of stock at average cost — a
 * made-to-order item (a plate, a juice) as its recipe ingredients, stocked goods and produce as themselves — and
 * uses up its stock batches (the given batch first, then first-expiring). kind: reason code (WASTE_KINDS).
 */
export async function logWasteTx(tx, ctx, { productId, quantity, reason, kind, batchId }) {
  const p = await tx.product.findFirst({ where: { id: productId, businessId: ctx.businessId, deletedAt: null } });
  if (!p) throw new NotFoundError('Product');
  const text = reason?.trim() || WASTE_KINDS[kind] || 'Waste';
  const parts = (await saleComponents(tx, ctx, { productId, quantity })) || [{ productId, quantity }];
  let cost = 0;
  for (const c of parts) {
    const res = await applyStockMovement(tx, ctx, { productId: c.productId, quantity: -c.quantity, type: 'waste', reason: `Waste: ${text}`, refType: 'waste' });
    if (res) await consumeBatches(tx, ctx, c.productId, c.quantity, { batchId: c.productId === productId ? batchId : undefined });
    cost += res ? Math.round(c.quantity * res.avgCostCents) : Math.round(c.quantity * Number(p.costCents));
  }
  return tx.foodWasteLog.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId, quantity, reason: text, kind: kind || null, batchId: batchId || null, costCents: cost, userId: ctx.userId } });
}

/** Waste log (all food platforms; Juice center adds reason codes and batch write-offs). */
export const wasteService = {
  log: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await logWasteTx(tx, ctx, input) })),
  list: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const rows = await tx.foodWasteLog.findMany({ where: { businessId: ctx.businessId, createdAt: { gte: start, lt: end } }, orderBy: { createdAt: 'desc' } });
    const products = new Map((await tx.product.findMany({ where: { id: { in: rows.map((r) => r.productId) } }, select: { id: true, name: true, unit: true } })).map((p) => [p.id, p]));
    const byKind = {};
    for (const r of rows) {
      const k = r.kind || 'OTHER';
      byKind[k] ||= { kind: k, label: WASTE_KINDS[k] || k, entries: 0, costCents: 0 };
      byKind[k].entries += 1; byKind[k].costCents += Number(r.costCents);
    }
    return {
      data: {
        rows: rows.map((r) => ({ ...r, productName: products.get(r.productId)?.name, unit: products.get(r.productId)?.unit })),
        totalCostCents: rows.reduce((s, r) => s + r.costCents, 0),
        byKind: Object.values(byKind).sort((a, b) => b.costCents - a.costCents),
      },
    };
  }),
};
