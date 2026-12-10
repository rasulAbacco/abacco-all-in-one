import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { emitEvent, logChange } from '../../shared/events/outbox.js';
import { nextNumber } from '../../shared/utils/numbers.js';
import { writeAudit } from '../audit/audit.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { inventoryRepository as repo } from './inventory.repository.js';

const r3 = (n) => Math.round(Number(n) * 1000) / 1000;

/**
 * Public API: apply a stock delta (positive = in, negative = out). Movements are append-only deltas
 * (offline-sync friendly). Average cost is updated on inbound movements with a unit cost.
 * Negative results are allowed for sales (flagged by the low-stock alert) but not for manual adjustments.
 */
export async function applyStockMovement(tx, ctx, { productId, variantKey = '', quantity, type, reason, refType, refId, unitCostCents, batchId, allowNegative = true }) {
  const delta = r3(quantity);
  if (!delta) return null;
  const product = await repo.product(tx, ctx, productId);
  if (!product) throw new NotFoundError('Product');
  if (!product.trackStock || product.kind === 'SERVICE') return null;
  const level = await repo.lockLevel(tx, ctx, productId, variantKey);
  const balance = r3(level.quantity + delta);
  if (balance < 0 && !allowNegative) throw new BusinessRuleError(`Not enough stock for ${product.name} (on hand ${level.quantity}).`, 'INSUFFICIENT_STOCK', { productId, onHand: level.quantity });
  let avg = level.avgCostCents || Number(product.costCents) || 0;
  if (delta > 0 && unitCostCents !== undefined && unitCostCents !== null) {
    const base = Math.max(level.quantity, 0);
    avg = Math.round((base * avg + delta * unitCostCents) / (base + delta));
  }
  await repo.setLevel(tx, level.id, balance, avg);
  const movement = await repo.createMovement(tx, ctx, { productId, variantKey, type, quantity: delta, balanceAfter: balance, unitCostCents: unitCostCents ?? avg, reason, refType, refId: refId ? String(refId) : null, batchId, userId: ctx.userId });
  await logChange(tx, ctx, 'stock_movement', movement.id, 'insert', { productId, variantKey, quantity: delta, type });
  const threshold = Number(product.lowStockThreshold);
  if (delta < 0 && threshold > 0 && level.quantity > threshold && balance <= threshold) {
    await emitEvent(tx, ctx, 'stock.low', { productId, name: product.name, quantity: balance, threshold });
    await notificationsService.notify(tx, ctx, { type: 'stock.low', title: `Low stock: ${product.name}`, body: `${balance} left (alert at ${threshold}).`, data: { productId } });
  }
  return { movement, balance, avgCostCents: avg };
}

/** Public API: the stock movements another feature posted (e.g. goods receipts), oldest first. Call inside withTenant. */
export async function movementsForRefs(tx, ctx, refType, refIds) {
  if (!refIds.length) return [];
  return (await repo.movementsForRefs(tx, ctx, refType, refIds.map(String))).map((m) => ({ ...m, quantity: Number(m.quantity), balanceAfter: Number(m.balanceAfter), unitCostCents: Number(m.unitCostCents) }));
}

/**
 * FEFO consumption of batches (expiry first) for batch-tracked products. With `batchId` that batch is used first
 * (writing off one expired delivery), then the rest FEFO.
 */
export async function consumeBatches(tx, ctx, productId, quantity, { batchId } = {}) {
  let remaining = r3(quantity);
  const batches = await repo.batches(tx, ctx, productId);
  if (batchId) batches.sort((a, b) => (a.id === batchId ? -1 : b.id === batchId ? 1 : 0));
  for (const b of batches) {
    if (remaining <= 0) break;
    const take = Math.min(Number(b.remainingQty), remaining);
    await repo.updateBatch(tx, b.id, { remainingQty: r3(Number(b.remainingQty) - take) });
    remaining = r3(remaining - take);
  }
}

export const inventoryService = {
  levels: (ctx, { lowOnly } = {}) => withTenant(ctx, async (tx) => {
    const rows = (await repo.levels(tx, ctx)).map((r) => ({ ...r, quantity: Number(r.quantity), lowStockThreshold: Number(r.lowStockThreshold), reorderQty: Number(r.reorderQty), costCents: Number(r.costCents), priceCents: Number(r.priceCents), avgCostCents: Number(r.avgCostCents) }))
      .map((r) => ({ ...r, valueCents: Math.round(Math.max(r.quantity, 0) * (r.avgCostCents || r.costCents)), status: r.quantity <= 0 ? 'OUT' : r.quantity <= r.lowStockThreshold ? 'LOW' : 'OK' }));
    const data = lowOnly ? rows.filter((r) => r.status !== 'OK') : rows;
    return { data, summary: { products: rows.length, low: rows.filter((r) => r.status === 'LOW').length, out: rows.filter((r) => r.status === 'OUT').length, valueCents: rows.reduce((s, r) => s + r.valueCents, 0) } };
  }),
  movements: (ctx, q) => withTenant(ctx, (tx) => repo.movements(tx, ctx, q)),

  adjust: (ctx, { productId, quantity, mode, reason, unitCostCents }) => withTenant(ctx, async (tx) => {
    let delta = quantity;
    if (mode === 'set') {
      const level = await repo.lockLevel(tx, ctx, productId, '');
      delta = r3(quantity - level.quantity);
    }
    const type = mode === 'waste' ? 'WASTAGE' : 'ADJUSTMENT';
    if (mode === 'waste') delta = -Math.abs(quantity);
    const result = await applyStockMovement(tx, ctx, { productId, quantity: delta, type, reason, unitCostCents, refType: 'adjustment', allowNegative: false });
    await writeAudit(tx, ctx, 'inventory.adjusted', { entity: 'product', entityId: productId, meta: { delta, mode, reason } });
    return { data: result };
  }),

  batches: (ctx, productId) => withTenant(ctx, async (tx) => ({ data: await repo.batches(tx, ctx, productId) })),

  counts: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.counts(tx, ctx) })),
  createCount: (ctx, { note, lines }) => withTenant(ctx, async (tx) => {
    const number = await nextNumber(tx, ctx.businessId, 'stock_count', 'CNT');
    const count = await repo.createCount(tx, ctx, { number, note, createdById: ctx.userId });
    for (const l of lines) {
      const level = await repo.lockLevel(tx, ctx, l.productId, '');
      await repo.addCountLine(tx, ctx, { countId: count.id, productId: l.productId, expectedQty: level.quantity, countedQty: l.countedQty });
    }
    return { data: await repo.count(tx, ctx, count.id) };
  }),
  postCount: (ctx, id) => withTenant(ctx, async (tx) => {
    const count = await repo.count(tx, ctx, id);
    if (!count) throw new NotFoundError('Stock count');
    if (count.status !== 'open') throw new BusinessRuleError('This count is already posted.', 'COUNT_POSTED');
    for (const l of count.lines) {
      const level = await repo.lockLevel(tx, ctx, l.productId, '');
      const delta = r3(Number(l.countedQty) - level.quantity);
      if (delta) await applyStockMovement(tx, ctx, { productId: l.productId, quantity: delta, type: 'COUNT', reason: `Stock count ${count.number}`, refType: 'stock_count', refId: count.id });
    }
    await repo.updateCount(tx, id, { status: 'posted', postedAt: new Date() });
    await writeAudit(tx, ctx, 'inventory.count.posted', { entity: 'stock_count', entityId: id });
    return { data: await repo.count(tx, ctx, id) };
  }),
};
