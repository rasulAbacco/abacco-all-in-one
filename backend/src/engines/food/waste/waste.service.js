import { withTenant } from '../../../shared/db/transaction.js';
import { NotFoundError } from '../../../shared/errors/index.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { applyStockMovement } from '../../../core/inventory/inventory.service.js';
import { explodeRecipe } from '../recipes/recipes.service.js';

/** Waste log: takes the item (or its recipe ingredients for prepared dishes) out of stock at average cost. */
export const wasteService = {
  log: (ctx, { productId, quantity, reason }) => withTenant(ctx, async (tx) => {
    const p = await tx.product.findFirst({ where: { id: productId, businessId: ctx.businessId, deletedAt: null } });
    if (!p) throw new NotFoundError('Product');
    const parts = (await explodeRecipe(tx, ctx, { productId, quantity })) || [{ productId, quantity }];
    let cost = 0;
    for (const c of parts) {
      const res = await applyStockMovement(tx, ctx, { productId: c.productId, quantity: -c.quantity, type: 'waste', reason: `Waste: ${reason}`, refType: 'waste' });
      cost += res ? Math.round(c.quantity * res.avgCostCents) : Math.round(c.quantity * Number(p.costCents));
    }
    return { data: await tx.foodWasteLog.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId, quantity, reason, costCents: cost, userId: ctx.userId } }) };
  }),
  list: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const rows = await tx.foodWasteLog.findMany({ where: { businessId: ctx.businessId, createdAt: { gte: start, lt: end } }, orderBy: { createdAt: 'desc' } });
    const names = new Map((await tx.product.findMany({ where: { id: { in: rows.map((r) => r.productId) } }, select: { id: true, name: true } })).map((p) => [p.id, p.name]));
    return { data: { rows: rows.map((r) => ({ ...r, productName: names.get(r.productId) })), totalCostCents: rows.reduce((s, r) => s + r.costCents, 0) } };
  }),
};
