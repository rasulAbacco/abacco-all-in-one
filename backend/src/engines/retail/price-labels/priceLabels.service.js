import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent, logChange } from '../../../shared/events/outbox.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { writeAudit } from '../../../core/audit/audit.service.js';

/** Shelf label document (the Bridge renders it on a label printer: name, price, unit price, barcode). */
function labelFor(p, currency) {
  const unitPrice = p.soldByWeight ? `${(p.priceCents / 100).toFixed(2)} / ${p.unit}` : null;
  return { productId: p.id, name: p.name, priceText: `${currency} ${(p.priceCents / 100).toFixed(2)}`, unitPrice, barcode: p.barcode || p.sku || p.plu, plu: p.plu };
}

export const priceLabelsService = {
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.retailPriceChangeBatch.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'desc' }, take: 100 }) })),
  /** Draft a batch of price changes (old price captured now for the audit trail). */
  create: (ctx, { lines, effectiveAt }) => withTenant(ctx, async (tx) => {
    const products = await tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: lines.map((l) => l.productId) }, deletedAt: null } });
    if (products.length !== new Set(lines.map((l) => l.productId)).size) throw new NotFoundError('Product');
    const byId = new Map(products.map((p) => [p.id, p]));
    const number = await nextNumber(tx, ctx.businessId, 'price_change', 'PC');
    const batch = await tx.retailPriceChangeBatch.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, number, effectiveAt: effectiveAt ? new Date(effectiveAt) : null, createdById: ctx.userId, lines: lines.map((l) => ({ productId: l.productId, name: byId.get(l.productId).name, oldPriceCents: byId.get(l.productId).priceCents, newPriceCents: l.newPriceCents })) } });
    return { data: batch };
  }),
  /** Apply: updates prices + price history in one transaction and returns the labels to print. */
  apply: (ctx, id) => withTenant(ctx, async (tx) => {
    const b = await tx.retailPriceChangeBatch.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!b) throw new NotFoundError('Price change');
    if (b.status !== 'draft') throw new BusinessRuleError('This price change was already applied or cancelled.', 'PRICE_CHANGE_DONE');
    const labels = [];
    for (const l of b.lines) {
      const p = await tx.product.update({ where: { id: l.productId, businessId: ctx.businessId }, data: { priceCents: l.newPriceCents, version: { increment: 1 } } });
      await tx.priceHistory.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId: l.productId, oldPriceCents: l.oldPriceCents, newPriceCents: l.newPriceCents, changedById: ctx.userId } });
      await logChange(tx, ctx, 'product', p.id, 'update', { priceCents: p.priceCents }, p.version);
      labels.push(labelFor(p, ctx.currency));
    }
    const out = await tx.retailPriceChangeBatch.update({ where: { id }, data: { status: 'applied', appliedAt: new Date() } });
    await writeAudit(tx, ctx, 'price_change.applied', { entity: 'price_change', entityId: id, after: { number: b.number, items: b.lines.length } });
    await emitEvent(tx, ctx, 'catalog.prices.changed', { batchId: id, count: b.lines.length });
    return { data: { batch: out, labels } };
  }),
  cancel: (ctx, id) => withTenant(ctx, async (tx) => {
    const b = await tx.retailPriceChangeBatch.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!b) throw new NotFoundError('Price change');
    if (b.status !== 'draft') throw new BusinessRuleError('Only drafts can be cancelled.', 'PRICE_CHANGE_DONE');
    return { data: await tx.retailPriceChangeBatch.update({ where: { id }, data: { status: 'cancelled' } }) };
  }),
  labels: (ctx, { productIds }) => withTenant(ctx, async (tx) => {
    const products = await tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: productIds }, deletedAt: null } });
    return { data: { document: { type: 'shelf_labels', labels: products.map((p) => labelFor(p, ctx.currency)) } } };
  }),
};
