import { withTenant } from '../../../shared/db/transaction.js';
import { NotFoundError } from '../../../shared/errors/index.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { applyStockMovement } from '../../../core/inventory/inventory.service.js';
import { explodeRecipe } from '../recipes/recipes.service.js';

/** Production batches (cold-pressed juice, bakery, sauces): consume recipe ingredients, add finished stock with expiry. */
export const productionService = {
  create: (ctx, { productId, quantity, expiresAt, notes }) => withTenant(ctx, async (tx) => {
    const p = await tx.product.findFirst({ where: { id: productId, businessId: ctx.businessId, deletedAt: null } });
    if (!p) throw new NotFoundError('Product');
    const number = await nextNumber(tx, ctx.businessId, 'production', 'PB');
    const batch = await tx.foodProductionBatch.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, number, productId, quantity, expiresAt: expiresAt ? new Date(expiresAt) : null, notes, userId: ctx.userId } });
    let cost = 0;
    for (const c of (await explodeRecipe(tx, ctx, { productId, quantity })) || []) {
      const res = await applyStockMovement(tx, ctx, { productId: c.productId, quantity: -c.quantity, type: 'production_use', reason: number, refType: 'production', refId: batch.id });
      if (res) cost += Math.round(c.quantity * res.avgCostCents);
    }
    const stockBatch = await tx.batch.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId, lotNumber: number, expiresAt: expiresAt ? new Date(expiresAt) : null, receivedQty: quantity, remainingQty: quantity, costCents: quantity ? Math.round(cost / quantity) : 0, origin: 'production' } });
    await applyStockMovement(tx, ctx, { productId, quantity, type: 'production', reason: number, refType: 'production', refId: batch.id, unitCostCents: quantity ? Math.round(cost / quantity) : 0, batchId: stockBatch?.id });
    return { data: { ...batch, ingredientCostCents: cost } };
  }),
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.foodProductionBatch.findMany({ where: { businessId: ctx.businessId }, orderBy: { producedAt: 'desc' }, take: 200 }) })),
};
