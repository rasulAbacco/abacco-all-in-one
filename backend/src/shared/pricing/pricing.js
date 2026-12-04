/**
 * Abacco bill calculation engine — integer cents, no floating-point money.
 * Shared verbatim by backend (authoritative) and frontend (instant POS feedback):
 * frontend/src/shared/utils/pricing.js is a copy kept identical by scripts/sync-shared.js (a test checks it).
 *
 * Order of operations
 *   line subtotal (unit + modifiers) × qty
 *   → line markdown (discountPercent) → promotion saving (promoDiscountCents, from promotions.js)
 *   → bill discount (PERCENT or FLAT cents), allocated across lines by largest remainder
 *   → tax per component, grouped by identical rate sets (exclusive or inclusive pricing)
 *   → service charge on the pre-tax net
 *   → extra charges (delivery, packaging, bag fees) → cash rounding.
 */

export const roundQty = (qty) => Math.round(Number(qty || 0) * 1000) / 1000;
const clamp = (n, min, max) => Math.min(max, Math.max(min, Number.isFinite(Number(n)) ? Number(n) : 0));
const roundHalfUp = (n) => Math.sign(n) * Math.round(Math.abs(n));

export const toCents = (amount) => roundHalfUp(Number(amount || 0) * 100);
export const fromCents = (cents) => Math.round(Number(cents || 0)) / 100;

/** Split `total` (integer) across `weights` proportionally; parts sum exactly to `total`. */
export function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (!total || sum <= 0) return weights.map(() => 0);
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((w) => (abs * Math.max(0, w)) / sum);
  const floors = raw.map(Math.floor);
  let remainder = abs - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - floors[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < order.length && remainder > 0; k += 1, remainder -= 1) floors[order[k][1]] += 1;
  return floors.map((f) => f * sign);
}

/** Split an amount into n near-equal integer parts (split bill equally). */
export function splitEqually(totalCents, parts) {
  const n = Math.max(1, Math.floor(parts));
  return allocate(totalCents, Array.from({ length: n }, () => 1));
}

function rateKey(rates) {
  return rates.map((r) => `${r.code}:${r.rate}`).sort().join('|');
}

/**
 * @param {object} input
 * @param {Array<{quantity:number, unitPriceCents:number, modifiersCents?:number, discountPercent?:number, promoDiscountCents?:number, taxRates?:Array<{code:string,name?:string,rate:number}>}>} input.lines
 * @param {{type:'percent'|'amount'|'PERCENT'|'FLAT', value:number}} [input.billDiscount] amount/FLAT value is in cents
 * @param {boolean} [input.pricesIncludeTax]
 * @param {number} [input.serviceChargeRate] percent
 * @param {number} [input.extraChargesCents]
 * @param {number} [input.roundingIncrementCents] 1 = no rounding, 5 = nickel rounding
 */
export function computeBill({ lines = [], billDiscount, pricesIncludeTax = false, serviceChargeRate = 0, extraChargesCents = 0, roundingIncrementCents = 1 } = {}) {
  const base = lines.map((line) => {
    const quantity = roundQty(line.quantity);
    const unit = Math.round(Number(line.unitPriceCents || 0)) + Math.round(Number(line.modifiersCents || 0));
    const discountPercent = clamp(line.discountPercent, 0, 100);
    const lineSubtotalCents = roundHalfUp(unit * quantity);
    const markdownCents = roundHalfUp((lineSubtotalCents * discountPercent) / 100);
    // Promotion saving comes on top of a manual markdown, never below zero.
    const promoDiscountCents = Math.min(Math.max(0, lineSubtotalCents - markdownCents), Math.max(0, Math.round(Number(line.promoDiscountCents || 0))));
    const lineDiscountCents = markdownCents + promoDiscountCents;
    const taxRates = (line.taxRates || []).map((r) => ({ code: r.code, name: r.name || r.code, rate: clamp(r.rate, 0, 100) }));
    return { quantity, unitTotalCents: unit, discountPercent, lineSubtotalCents, promoDiscountCents, lineDiscountCents, afterMarkdownCents: lineSubtotalCents - lineDiscountCents, taxRates };
  });

  const subtotalCents = base.reduce((s, l) => s + l.lineSubtotalCents, 0);
  const lineDiscountCents = base.reduce((s, l) => s + l.lineDiscountCents, 0);
  const afterMarkdowns = subtotalCents - lineDiscountCents;

  const type = ['FLAT', 'AMOUNT'].includes(String(billDiscount?.type || '').toUpperCase()) ? 'FLAT' : 'PERCENT';
  const value = Math.max(0, Number(billDiscount?.value || 0));
  const billDiscountCents = type === 'PERCENT'
    ? roundHalfUp((afterMarkdowns * clamp(value, 0, 100)) / 100)
    : Math.min(Math.max(afterMarkdowns, 0), Math.round(value));

  const shares = allocate(billDiscountCents, base.map((l) => l.afterMarkdownCents));
  const withNet = base.map((l, i) => ({ ...l, billDiscountShareCents: shares[i], netCents: l.afterMarkdownCents - shares[i], taxCents: 0 }));

  // Tax: group lines with the same rate set; compute per component on the group, then allocate back to lines.
  const groups = new Map();
  withNet.forEach((l, i) => {
    if (!l.taxRates.length) return;
    const key = rateKey(l.taxRates);
    if (!groups.has(key)) groups.set(key, { rates: l.taxRates, idx: [] });
    groups.get(key).idx.push(i);
  });
  const breakdown = new Map();
  for (const { rates, idx } of groups.values()) {
    const gross = idx.reduce((s, i) => s + withNet[i].netCents, 0);
    const totalRate = rates.reduce((s, r) => s + r.rate, 0);
    let componentTax;
    let taxable;
    if (pricesIncludeTax) {
      taxable = roundHalfUp((gross * 100) / (100 + totalRate));
      componentTax = allocate(gross - taxable, rates.map((r) => r.rate));
    } else {
      taxable = gross;
      componentTax = rates.map((r) => roundHalfUp((gross * r.rate) / 100));
    }
    rates.forEach((r, k) => {
      const prev = breakdown.get(r.code) || { code: r.code, name: r.name, rate: r.rate, taxableCents: 0, taxCents: 0 };
      prev.taxableCents += taxable;
      prev.taxCents += componentTax[k];
      breakdown.set(r.code, prev);
    });
    const groupTax = componentTax.reduce((a, b) => a + b, 0);
    const perLine = allocate(groupTax, idx.map((i) => withNet[i].netCents));
    idx.forEach((i, k) => { withNet[i].taxCents = perLine[k]; });
  }

  const taxCents = withNet.reduce((s, l) => s + l.taxCents, 0);
  const netCents = withNet.reduce((s, l) => s + l.netCents, 0);
  const preTaxNet = pricesIncludeTax ? netCents - taxCents : netCents;
  const serviceChargeCents = roundHalfUp((preTaxNet * clamp(serviceChargeRate, 0, 100)) / 100);
  const extra = Math.max(0, Math.round(Number(extraChargesCents || 0)));
  const unrounded = (pricesIncludeTax ? netCents : netCents + taxCents) + serviceChargeCents + extra;
  const inc = Math.max(1, Math.round(roundingIncrementCents || 1));
  const totalCents = inc > 1 ? Math.round(unrounded / inc) * inc : unrounded;

  return {
    lines: withNet.map((l) => ({
      quantity: l.quantity, unitTotalCents: l.unitTotalCents, discountPercent: l.discountPercent,
      lineSubtotalCents: l.lineSubtotalCents, lineDiscountCents: l.lineDiscountCents, promoDiscountCents: l.promoDiscountCents,
      billDiscountShareCents: l.billDiscountShareCents, netCents: l.netCents, taxCents: l.taxCents,
      totalCents: pricesIncludeTax ? l.netCents : l.netCents + l.taxCents,
    })),
    subtotalCents,
    lineDiscountCents,
    promoDiscountCents: base.reduce((s, l) => s + l.promoDiscountCents, 0),
    billDiscountCents,
    discountTotalCents: lineDiscountCents + billDiscountCents,
    taxableCents: preTaxNet,
    taxCents,
    taxBreakdown: [...breakdown.values()],
    serviceChargeCents,
    extraChargesCents: extra,
    roundingCents: totalCents - unrounded,
    totalCents,
  };
}

/** Change due for a cash tender; negative tendered or short tender returns 0 change. */
export function changeDue(tenderedCents, dueCents) {
  return Math.max(0, Math.round(tenderedCents) - Math.round(dueCents));
}

/** Effective discount percent of a bill (for role limit checks). */
export function discountPercentOf(bill) {
  const base = bill.subtotalCents;
  return base > 0 ? (bill.discountTotalCents / base) * 100 : 0;
}
