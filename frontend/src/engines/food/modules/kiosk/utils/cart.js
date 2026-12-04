import { computeBill } from '../../../../../shared/utils/pricing.js';
import { applyPromotions } from '../../../../../shared/utils/promotions.js';

/** Same item with the same options and note = one basket line (quantity adds up). */
export const lineKey = ({ productId, variantId, modifierIds = [], notes = '' }) => [productId, variantId || '', [...modifierIds].sort().join(','), notes.trim()].join('|');

/** Price of one unit with its size and options. */
export function unitPrice(product, variantId, modifierIds = []) {
  const variant = variantId ? product.variants.find((v) => v.id === variantId) : null;
  const mods = product.modifierGroups.flatMap((g) => g.modifiers).filter((m) => modifierIds.includes(m.id));
  return { unitPriceCents: variant ? variant.priceCents : product.priceCents, modifiersCents: mods.reduce((s, m) => s + m.priceCents, 0), variant, mods };
}

/** Required option groups still missing a choice (min not reached). */
export function missingChoices(product, modifierIds = []) {
  return product.modifierGroups.filter((g) => g.modifiers.filter((m) => modifierIds.includes(m.id)).length < g.minSelect);
}

/**
 * Basket preview with the same promotions and bill maths the server uses (shared/utils copies of the backend
 * engine). The server prices the order again when it is placed and that total is what the guest pays.
 */
export function previewBasket(lines, productsById, offers, { pricesIncludeTax = false, serviceChargeRate = 0, roundingIncrementCents = 1, orderType } = {}) {
  const rows = lines.map((l) => ({ ...l, product: productsById.get(l.productId) })).filter((l) => l.product);
  const promo = applyPromotions(rows.map((l) => ({ productId: l.productId, categoryId: l.product.categoryId, quantity: l.quantity, unitPriceCents: l.unitPriceCents + l.modifiersCents })), offers || []);
  const bill = computeBill({
    lines: rows.map((l, i) => ({ quantity: l.quantity, unitPriceCents: l.unitPriceCents, modifiersCents: l.modifiersCents, promoDiscountCents: promo.lineDiscountCents[i], taxRates: l.product.taxRates || [] })),
    pricesIncludeTax, serviceChargeRate: orderType === 'DINE_IN' ? serviceChargeRate : 0, roundingIncrementCents,
  });
  return { ...bill, savingsCents: promo.totalCents, applied: promo.applied, lineLabels: promo.lineLabels, itemCount: rows.reduce((s, l) => s + l.quantity, 0) };
}

/** Offer labels that apply to a product (directly or through its category), for badges on menu cards. */
export function offersFor(product, offers = []) {
  return offers.filter((o) => o.productIds.includes(product.id) || (product.categoryId && o.categoryIds.includes(product.categoryId)));
}

export const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
