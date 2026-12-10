/**
 * Juice center rules — pure functions, integer cents, weights in kg with gram precision. Shared verbatim by the
 * backend (authoritative) and the frontend (fruit stock, combo builder, waste screens):
 * frontend/src/engines/food/modules/juice/utils/juice.rules.js is a copy kept identical by scripts/sync-shared.js.
 *
 * Produce: fresh fruit and vegetables are ingredients stocked in kg (or "each" for coconuts, pineapples …) with
 * attributes.produce = { shelfLifeDays }. Every delivery is a stock batch with a use-by date (received date +
 * shelf life unless typed), used first-expiring-first by sales, and written off as waste when it is past use-by.
 * Juices take fruit off stock through their recipe per size (e.g. Large Fresh Orange = 0.900 kg oranges).
 *
 * Combos: a combo is a menu item (kind BUNDLE) at a deal price with choice slots ("Juice", "Snack"). Each slot is
 * one modifier group per pick ("Juice 1", "Juice 2"), each option an item at a size with an optional upcharge,
 * so the till, KDS and receipt show the choices and each chosen juice's recipe comes off stock.
 */
export const WASTE_KINDS = {
  SPOILED: 'Spoiled / mouldy',
  EXPIRED: 'Past use-by',
  BRUISED: 'Bruised / damaged',
  DROPPED: 'Dropped / spilled',
  OVERMADE: 'Made too much',
  QUALITY: 'Quality / remade',
  OTHER: 'Other',
};
export const WASTE_KIND_KEYS = Object.keys(WASTE_KINDS);
export const PRODUCE_UNITS = ['kg', 'each'];
export const DEFAULT_SHELF_DAYS = 5;
/** Days before use-by when produce counts as "use soon". */
export const SOON_DAYS = 2;
export const MAX_COMBO_PICKS = 4;

const r3 = (n) => Math.round(Number(n || 0) * 1000) / 1000;
const DAY = 86400000;
const ymd = (v) => (typeof v === 'string' ? v.slice(0, 10) : new Date(v).toISOString().slice(0, 10));

/** Produce settings of a product (attributes.produce), or null when it is not set up as produce. */
export function produceOf(product) {
  const p = product?.attributes?.produce;
  if (!p || typeof p !== 'object') return null;
  const days = Number(p.shelfLifeDays);
  return { shelfLifeDays: Number.isFinite(days) && days > 0 ? Math.round(days) : DEFAULT_SHELF_DAYS };
}

/** Use-by date (YYYY-MM-DD) of produce received on `received` that keeps `shelfLifeDays` days. */
export function useByFrom(received, shelfLifeDays = DEFAULT_SHELF_DAYS) {
  const t = Date.parse(`${ymd(received)}T00:00:00Z`);
  return new Date(t + Math.max(0, Math.round(Number(shelfLifeDays) || 0)) * DAY).toISOString().slice(0, 10);
}

/** Whole days from `today` to `expiresAt` (both dates; negative = past use-by), or null without a date. */
export function daysLeft(expiresAt, today) {
  if (!expiresAt) return null;
  return Math.round((Date.parse(`${ymd(expiresAt)}T00:00:00Z`) - Date.parse(`${ymd(today)}T00:00:00Z`)) / DAY);
}

/** EXPIRED (past use-by), TODAY (use today), SOON (within SOON_DAYS), FRESH, or NONE (no use-by date). */
export function freshness(days) {
  if (days === null || days === undefined) return 'NONE';
  if (days < 0) return 'EXPIRED';
  if (days === 0) return 'TODAY';
  if (days <= SOON_DAYS) return 'SOON';
  return 'FRESH';
}

/** "1.25 kg" / "250 g" for kg; "12" for each. */
export function formatQty(qty, unit = 'kg') {
  const q = r3(qty);
  if (unit !== 'kg') return `${q}${unit === 'each' ? '' : ` ${unit}`}`;
  if (Math.abs(q) < 1 && q !== 0) return `${Math.round(q * 1000)} g`;
  return `${q} kg`;
}

/** Share of what left stock that was thrown away (waste / (used + waste)), in % with one decimal. */
export function wastePercent(wasteQty, usedQty) {
  const w = Math.max(0, Number(wasteQty) || 0); const u = Math.max(0, Number(usedQty) || 0);
  return w + u > 0 ? Math.round((w / (w + u)) * 1000) / 10 : 0;
}

/** Cost of `qty` at `centsPerUnit` (per kg or each), whole cents. */
export const costOf = (qty, centsPerUnit) => Math.round(Number(qty || 0) * Number(centsPerUnit || 0));

/** Modifier-group names for a slot: "Juice" for one pick, "Juice 1", "Juice 2" … for several. */
export function slotGroupNames(slot) {
  const n = Math.max(1, Math.min(MAX_COMBO_PICKS, Math.round(Number(slot?.count) || 1)));
  return n === 1 ? [slot.label] : Array.from({ length: n }, (_, i) => `${slot.label} ${i + 1}`);
}

/** Problems with combo slots (empty list = fine). Options: [{ productId, variantId?, upchargeCents? }]. */
export function comboProblems(slots) {
  const out = [];
  if (!Array.isArray(slots) || !slots.length) return ['Add at least one choice (e.g. "Juice").'];
  const labels = new Set();
  slots.forEach((s, i) => {
    const label = String(s?.label || '').trim();
    if (!label) out.push(`Choice ${i + 1} needs a name.`);
    else if (labels.has(label.toLowerCase())) out.push(`Two choices are called "${label}".`);
    labels.add(label.toLowerCase());
    if (!Array.isArray(s?.options) || !s.options.length) out.push(`${label || `Choice ${i + 1}`}: pick at least one item.`);
    const keys = new Set();
    for (const o of s?.options || []) {
      const k = `${o.productId}|${o.variantId || ''}`;
      if (keys.has(k)) out.push(`${label || `Choice ${i + 1}`}: the same item and size is listed twice.`);
      keys.add(k);
    }
  });
  if (!slots.some((s) => !s?.optional)) out.push('At least one choice must be required.');
  return out;
}

/**
 * What a combo saves against buying the picks on their own: regular = sum of the picks' own prices.
 * Never negative (a combo that costs more saves nothing).
 */
export function comboSaving(comboPriceCents, regularPricesCents) {
  const regular = (regularPricesCents || []).reduce((s, c) => s + Math.max(0, Math.round(Number(c) || 0)), 0);
  return { regularCents: regular, savingCents: Math.max(0, regular - Math.round(Number(comboPriceCents) || 0)) };
}

/** Lowest and highest regular price of a combo (cheapest and dearest pick in every required slot, × picks). */
export function comboPriceRange(slots, priceOf) {
  let low = 0; let high = 0;
  for (const s of slots || []) {
    const prices = (s.options || []).map((o) => Number(priceOf(o)) || 0);
    if (!prices.length) continue;
    const n = Math.max(1, Math.round(Number(s.count) || 1));
    if (!s.optional) low += Math.min(...prices) * n;
    high += Math.max(...prices) * n;
  }
  return { lowCents: low, highCents: high };
}
