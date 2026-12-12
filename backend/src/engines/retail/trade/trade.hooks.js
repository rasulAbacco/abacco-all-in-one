import { registerOrderHook } from '../../../core/orders/orders.hooks.js';
import { tradeRepository as repo } from './trade.repository.js';
import { tradeTermsFor } from './tradeAccounts.service.js';
import { tradeUnitPrice } from './trade.rules.js';

const key = (productId, variantId) => `${productId}:${variantId || ''}`;

/** Catalogue (list) price of each product / variant on the new lines. */
async function listPrices(tx, ctx, lines) {
  const ids = [...new Set(lines.map((l) => l.productId))];
  const products = await tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: ids } }, select: { id: true, priceCents: true, variants: { select: { id: true, priceCents: true } } } });
  const m = new Map();
  for (const p of products) {
    m.set(key(p.id), Number(p.priceCents));
    for (const v of p.variants) m.set(key(p.id, v.id), Number(v.priceCents));
  }
  return m;
}

/**
 * Order hook (priceLines), hardware trade counter. New lines on a bill made from a quote get the quoted price;
 * otherwise a contractor on trade terms gets their trade price (list less their trade discount). Lines with a
 * manager price override, or already priced by another rule, are left alone.
 */
export async function tradePriceLines(tx, ctx, order, lines) {
  const candidates = lines.filter((l) => l.productId && !l.priceNote);
  if (!candidates.length) return;
  const quoteId = order.meta?.quoteId;
  const quote = quoteId && ctx.modules?.includes('quotes') ? await repo.quote(tx, ctx, quoteId) : null;
  const trade = await tradeTermsFor(tx, ctx, order.customerId);
  if (!quote && !trade?.discountPercent) return;
  const list = await listPrices(tx, ctx, candidates);
  const quoted = new Map((quote?.lines || []).filter((l) => l.productId).map((l) => [key(l.productId, l.variantId), l]));
  for (const l of candidates) {
    const listPrice = list.get(key(l.productId, l.variantId));
    if (listPrice === undefined || Number(l.unitPriceCents) !== listPrice) continue; // price override: keep it
    const q = quoted.get(key(l.productId, l.variantId));
    if (q) {
      if (Number(q.unitPriceCents) === listPrice) continue;
      l.regularPriceCents = listPrice;
      l.unitPriceCents = Number(q.unitPriceCents);
      l.priceNote = `Quote ${quote.number}`;
    } else if (trade?.discountPercent) {
      const price = tradeUnitPrice(listPrice, trade.discountPercent);
      if (price === listPrice) continue;
      l.regularPriceCents = listPrice;
      l.unitPriceCents = price;
      l.priceNote = `Trade price (${trade.discountPercent}% off)`;
    }
  }
}

export function registerTradeHooks() {
  registerOrderHook('priceLines', 'retail', tradePriceLines);
}
