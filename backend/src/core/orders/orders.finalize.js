import { emitEvent, logChange } from '../../shared/events/outbox.js';
import { nextNumber } from '../../shared/utils/numbers.js';
import { applyStockMovement, consumeBatches } from '../inventory/inventory.service.js';
import { postCustomerLedger, recordCustomerVisit } from '../customers/customers.service.js';
import { ordersRepository as repo } from './orders.repository.js';
import { resolveStockLines, runOrderHooks } from './orders.hooks.js';

/** A component (bundle item, modifier ingredient) goes through the engine hook too: a juice in a combo uses its recipe. */
async function componentStock(tx, ctx, productId, variantId, quantity) {
  return (await resolveStockLines(tx, ctx, { productId, variantId: variantId || null, quantity })) || [{ productId, quantity, viaRecipe: true }];
}

/**
 * What a sold line takes out of stock: engine hook (recipes) → bundle components → the product itself,
 * plus modifier ingredients ("extra cheese"). Bundle components and modifier ingredients that have their own
 * recipe (a combo's juice, chosen at a size) are resolved through the engine hook as well.
 */
export async function stockComponents(tx, ctx, line, productsById) {
  const qty = Number(line.quantity);
  const out = [];
  const hooked = await resolveStockLines(tx, ctx, line);
  if (hooked) out.push(...hooked);
  else {
    const p = productsById.get(line.productId);
    if (p?.kind === 'BUNDLE' && p.bundleItems.length) for (const b of p.bundleItems) out.push(...await componentStock(tx, ctx, b.productId, b.variantId, Number(b.quantity) * qty));
    else if (p) out.push({ productId: p.id, variantKey: line.variantId || '', quantity: qty, self: true });
  }
  for (const m of line.modifiers || []) if (m.ingredientProductId && m.ingredientQty) out.push(...await componentStock(tx, ctx, m.ingredientProductId, m.ingredientVariantId, Number(m.ingredientQty) * qty));
  return out;
}

export async function deductStock(tx, ctx, order, sign = -1, lines = order.lines.filter((l) => l.status === 'ACTIVE' && l.productId)) {
  const products = await repo.products(tx, ctx, [...new Set(lines.map((l) => l.productId))]);
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const line of lines) {
    for (const c of await stockComponents(tx, ctx, line, byId)) {
      await applyStockMovement(tx, ctx, { productId: c.productId, variantKey: c.variantKey || '', quantity: sign * c.quantity, type: sign < 0 ? 'sale' : 'sale_reversal', reason: order.number, refType: 'order', refId: order.id });
      if (sign < 0) await consumeBatches(tx, ctx, c.productId, c.quantity);
    }
  }
}

function invoiceSnapshot(ctx, order) {
  return {
    business: { name: ctx.businessName, currency: order.currency, header: ctx.settings?.receiptHeader ?? null, footer: ctx.settings?.receiptFooter ?? null },
    order: { number: order.number, orderType: order.orderType, tableId: order.tableId, customerName: order.customerName, customerPhone: order.customerPhone, soldAt: order.soldAt },
    lines: order.lines.filter((l) => l.status === 'ACTIVE').map((l) => ({ name: l.name, sku: l.sku, quantity: Number(l.quantity), unit: l.unit, unitPriceCents: l.unitPriceCents, modifiers: (l.modifiers || []).map((m) => ({ name: m.name, priceCents: m.priceCents })), discountCents: l.lineDiscountCents + l.billDiscountShareCents, taxCents: l.taxCents, totalCents: l.totalCents })),
    totals: { subtotalCents: order.subtotalCents, discountCents: order.lineDiscountCents + order.billDiscountCents, serviceChargeCents: order.serviceChargeCents, extraChargesCents: order.extraChargesCents, taxCents: order.taxCents, taxBreakdown: order.taxBreakdown, roundingCents: order.roundingCents, totalCents: order.totalCents, tipCents: order.tipCents },
    payments: order.payments.filter((p) => p.status === 'captured').map((p) => ({ method: p.method, amountCents: p.amountCents, tenderedCents: p.tenderedCents, changeCents: p.changeCents, cardLast4: p.cardLast4, reference: p.reference })),
    pricesIncludeTax: order.pricesIncludeTax,
  };
}

/** Closes a fully paid order: stock, invoice, loyalty, customer stats, events, engine hooks. */
export async function finalizeOrder(tx, ctx, orderId, { soldAt } = {}) {
  const order = await repo.get(tx, ctx, orderId);
  const now = new Date();
  await repo.update(tx, ctx, orderId, { status: 'PAID', closedAt: now, soldAt: soldAt ? new Date(soldAt) : now, version: { increment: 1 } });
  await deductStock(tx, ctx, order);
  const paid = await repo.get(tx, ctx, orderId);
  const number = await nextNumber(tx, ctx.businessId, 'invoice', ctx.settings?.invoicePrefix || 'INV');
  await repo.createInvoice(tx, ctx, { number, orderId, totalCents: paid.totalCents, taxCents: paid.taxCents, snapshot: invoiceSnapshot(ctx, paid) });
  if (paid.customerId) {
    await recordCustomerVisit(tx, ctx, paid.customerId, paid.totalCents);
    if (ctx.modules?.includes('loyalty')) {
      const viaLoyalty = paid.payments.filter((p) => p.method === 'LOYALTY' && p.status === 'captured').reduce((s, p) => s + p.amountCents, 0);
      const points = Math.floor(((paid.totalCents - viaLoyalty) / 100) * Number(ctx.settings?.loyalty?.pointsPerUnit ?? 1));
      if (points > 0) {
        await postCustomerLedger(tx, ctx, { customerId: paid.customerId, ledger: 'loyalty', type: 'earn', amount: points, refType: 'order', refId: orderId });
        await repo.update(tx, ctx, orderId, { meta: { ...(paid.meta || {}), loyaltyEarned: points } });
      }
    }
  }
  await runOrderHooks('afterPaid', ctx, tx, ctx, paid);
  await logChange(tx, ctx, 'order', orderId, 'update', { status: 'PAID' });
  await emitEvent(tx, ctx, 'order.paid', { orderId, number: paid.number, totalCents: paid.totalCents, tableId: paid.tableId, invoiceNumber: number });
  return repo.get(tx, ctx, orderId);
}
