import { computeBill } from '../../shared/pricing/pricing.js';
import { applyPromotions } from '../../shared/pricing/promotions.js';
import { couponById, promotionsForPricing } from '../billing/promotions.service.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { resolveTaxRates } from '../tax/tax.service.js';
import { requirePermissionOrOverride } from '../roles-permissions/overrides.service.js';
import { ordersRepository as repo } from './orders.repository.js';

/**
 * Turns POS line input into priced, snapshotted order lines (server is authoritative: prices, modifiers and
 * taxes come from the catalog, never from the client).
 */
export async function buildLines(tx, ctx, inputLines) {
  const ids = [...new Set(inputLines.filter((l) => l.productId).map((l) => l.productId))];
  const products = await repo.productsForPricing(tx, ctx, ids);
  const byId = new Map(products.map((p) => [p.id, p]));
  const taxes = await resolveTaxRates(tx, ctx, products);
  const defaultTaxes = (await resolveTaxRates(tx, ctx, [{ id: '__open__' }])).get('__open__');
  return inputLines.map((l) => {
    const manual = l.discountPercent !== undefined && l.discountPercent !== null && l.discountPercent !== Number(byId.get(l.productId)?.discountPercent ?? 0);
    if (manual) enforceDiscountLimit(ctx, l.discountPercent, { scope: 'line', productId: l.productId });
    if (!l.productId) {
      // Open item (custom price) — needs price override permission.
      requirePermissionOrOverride(ctx, 'orders.price.override', { item: l.name });
      return { productId: null, variantId: null, categoryId: null, name: l.name || 'Open item', sku: null, unit: 'each', soldByWeight: false, quantity: l.quantity, unitPriceCents: l.priceOverrideCents ?? 0, modifiersCents: 0, modifiers: [], discountPercent: l.discountPercent ?? 0, taxRates: l.taxExempt ? [] : defaultTaxes, unitCostCents: 0, notes: l.notes, seat: l.seat, course: l.course, stationId: l.stationId ?? null };
    }
    const p = byId.get(l.productId);
    if (!p) throw new NotFoundError('Product');
    if (!p.isAvailable) throw new BusinessRuleError(`${p.name} is not available right now.`, 'ITEM_UNAVAILABLE', { productId: p.id });
    if (!p.soldByWeight && Math.abs(l.quantity - Math.round(l.quantity)) > 1e-9 && p.unit === 'each') throw new BusinessRuleError(`${p.name} is sold in whole units.`, 'QTY_NOT_WHOLE');
    const variant = l.variantId ? p.variants.find((v) => v.id === l.variantId && v.isActive) : null;
    if (l.variantId && !variant) throw new NotFoundError('Variant');
    // Modifiers must belong to the product's groups and respect min/max per group.
    const groups = p.modifierGroups.map((pg) => pg.group);
    const chosen = [];
    for (const g of groups) {
      const picked = g.modifiers.filter((m) => (l.modifierIds || []).includes(m.id) && m.isActive);
      if (picked.length < g.minSelect) throw new BusinessRuleError(`Choose at least ${g.minSelect} for ${g.name}.`, 'MODIFIER_REQUIRED', { groupId: g.id });
      if (picked.length > g.maxSelect) throw new BusinessRuleError(`Choose at most ${g.maxSelect} for ${g.name}.`, 'MODIFIER_TOO_MANY', { groupId: g.id });
      chosen.push(...picked.map((m) => ({ id: m.id, groupId: g.id, group: g.name, name: m.name, priceCents: m.priceCents, ingredientProductId: m.ingredientProductId, ingredientQty: m.ingredientQty, ...(m.ingredientVariantId ? { ingredientVariantId: m.ingredientVariantId } : {}) })));
    }
    if ((l.modifierIds || []).length !== chosen.length) throw new BusinessRuleError('A selected option does not belong to this item.', 'MODIFIER_INVALID');
    let unitPriceCents = variant ? variant.priceCents : p.priceCents;
    if (l.priceOverrideCents !== undefined && l.priceOverrideCents !== null && l.priceOverrideCents !== unitPriceCents) {
      requirePermissionOrOverride(ctx, 'orders.price.override', { productId: p.id });
      unitPriceCents = l.priceOverrideCents;
    }
    return {
      productId: p.id, variantId: variant?.id ?? null, categoryId: p.categoryId, name: variant ? `${p.name} (${variant.name})` : p.name, sku: variant?.sku ?? p.sku,
      unit: p.unit, soldByWeight: p.soldByWeight, quantity: l.quantity, unitPriceCents, modifiersCents: chosen.reduce((s, m) => s + m.priceCents, 0), modifiers: chosen,
      discountPercent: l.discountPercent ?? p.discountPercent ?? 0, taxRates: taxes.get(p.id) || [], unitCostCents: variant?.costCents || p.costCents || 0,
      notes: l.notes, seat: l.seat, course: l.course, stationId: l.stationId ?? p.stationId, ageRestricted: p.ageRestricted, kitchenName: p.kitchenName,
    };
  });
}

/**
 * Manual discount limit by role (Blueprint 4.10). Catalog promotions are not manual discounts.
 * Above the role's maxDiscountPercent a manager override (orders.discount.override) is required.
 */
export function enforceDiscountLimit(ctx, percent, details = {}) {
  if (!percent) return;
  requirePermissionOrOverride(ctx, 'orders.discount.apply', details);
  const limit = Number(ctx.limits?.maxDiscountPercent ?? ctx.settings?.maxDiscountPercent ?? 0);
  if (percent > limit + 1e-9) requirePermissionOrOverride(ctx, 'orders.discount.override', { ...details, discountPercent: Math.round(percent * 100) / 100, limitPercent: limit });
}

export function serviceChargeFor(ctx, orderType, explicitRate) {
  if (explicitRate !== undefined && explicitRate !== null) return explicitRate;
  return ['DINE_IN', 'TAB'].includes(orderType) ? Number(ctx.settings?.serviceChargeRate || 0) : 0;
}

/**
 * Coupon on the bill → bill discount. A coupon replaces any manual bill discount; it needs no discount permission
 * (the manager set it up) but only counts while the bill meets its minimum spend.
 */
async function couponDiscount(tx, ctx, order, spendCents) {
  if (!order.couponId) return null;
  const c = await couponById(tx, ctx, order.couponId);
  if (!c) return { note: 'Coupon removed', discount: null };
  if (spendCents < Number(c.minSpendCents || 0)) return { coupon: c, discount: null, note: `Spend ${(Number(c.minSpendCents) / 100).toFixed(2)} to use ${c.code}` };
  return { coupon: c, discount: { type: c.type === 'PERCENT' ? 'percent' : 'amount', value: Number(c.value) } };
}

const rateSig = (rates) => JSON.stringify((rates || []).map((r) => [r.code, Number(r.rate)]).sort());

/**
 * A bill that is still open and unpaid is taxed at today's rates: when the owner changes a rate or a group in
 * Settings → Tax, open tables / takeaways / held sales pick it up the next time they are priced. Paid or part-paid
 * bills keep the rates they were charged at. Open items (no product) keep theirs (tax-exempt stays exempt).
 */
async function refreshLineTaxes(tx, ctx, order, lines) {
  if (!['OPEN', 'HELD'].includes(order.status) || Number(order.paidCents || 0) > 0) return;
  const ids = [...new Set(lines.filter((l) => l.productId).map((l) => l.productId))];
  if (!ids.length) return;
  const products = await repo.productsForPricing(tx, ctx, ids);
  const taxes = await resolveTaxRates(tx, ctx, products);
  for (const l of lines) {
    if (!l.productId || !taxes.has(l.productId)) continue;
    const now = taxes.get(l.productId);
    if (rateSig(now) === rateSig(l.taxRates)) continue;
    await repo.updateLine(tx, ctx, l.id, { taxRates: now });
    l.taxRates = now;
  }
}

/** Recomputes all totals of an order from its active lines (promotions and coupon included) and persists them. */
export async function repriceOrder(tx, ctx, orderId, { checkDiscount = false } = {}) {
  const order = await repo.getForUpdate(tx, ctx, orderId);
  const lines = order.lines.filter((l) => l.status === 'ACTIVE');
  await refreshLineTaxes(tx, ctx, order, lines);
  // Comped / manually marked-down lines keep their markdown; promotions are worked out on the catalogue price.
  const promos = await promotionsForPricing(tx, ctx);
  const promo = applyPromotions(lines.map((l) => ({ productId: l.productId, categoryId: l.categoryId, quantity: Number(l.quantity), unitPriceCents: Number(l.unitPriceCents) + Number(l.modifiersCents || 0), soldByWeight: l.soldByWeight })), promos, { member: !!order.customerId });
  const priced = (billDiscount) => computeBill({
    lines: lines.map((l, i) => ({ quantity: Number(l.quantity), unitPriceCents: l.unitPriceCents, modifiersCents: l.modifiersCents, discountPercent: Number(l.discountPercent), promoDiscountCents: Number(l.discountPercent) >= 100 ? 0 : promo.lineDiscountCents[i], taxRates: l.taxRates })),
    billDiscount, pricesIncludeTax: order.pricesIncludeTax, serviceChargeRate: Number(order.serviceChargeRate), extraChargesCents: order.extraChargesCents,
    roundingIncrementCents: ctx.settings?.roundingIncrementCents ?? 1,
  });
  const manual = order.billDiscountType ? { type: order.billDiscountType, value: Number(order.billDiscountValue) } : null;
  let bill = priced(order.couponId ? null : manual);
  const coupon = await couponDiscount(tx, ctx, order, bill.subtotalCents - bill.lineDiscountCents);
  if (coupon?.discount) bill = priced(coupon.discount);
  if (checkDiscount && !order.couponId && bill.billDiscountCents > 0) {
    const base = bill.subtotalCents - bill.lineDiscountCents;
    enforceDiscountLimit(ctx, base > 0 ? (bill.billDiscountCents / base) * 100 : 100, { scope: 'bill' });
  }
  for (let i = 0; i < lines.length; i += 1) {
    const c = bill.lines[i];
    await repo.updateLine(tx, ctx, lines[i].id, { lineSubtotalCents: c.lineSubtotalCents, lineDiscountCents: c.lineDiscountCents, promoDiscountCents: c.promoDiscountCents, billDiscountShareCents: c.billDiscountShareCents, taxCents: c.taxCents, netCents: c.netCents, totalCents: c.totalCents });
  }
  const applied = promo.applied.map((a) => ({ ...a, kind: 'promotion' }));
  if (coupon?.coupon) applied.push({ kind: 'coupon', id: coupon.coupon.id, name: coupon.coupon.name, code: coupon.coupon.code, label: coupon.coupon.type === 'PERCENT' ? `${Number(coupon.coupon.value)}% off` : `${(Number(coupon.coupon.value) / 100).toFixed(2)} off`, savingsCents: coupon.discount ? bill.billDiscountCents : 0, note: coupon.note || null });
  const cost = lines.reduce((s, l) => s + Math.round(Number(l.quantity) * l.unitCostCents), 0);
  return repo.update(tx, ctx, orderId, {
    subtotalCents: bill.subtotalCents, lineDiscountCents: bill.lineDiscountCents, billDiscountCents: bill.billDiscountCents, serviceChargeCents: bill.serviceChargeCents,
    taxCents: bill.taxCents, taxBreakdown: bill.taxBreakdown, roundingCents: bill.roundingCents, totalCents: bill.totalCents, costCents: cost, promotions: applied, version: { increment: 1 },
  });
}
