import { happyHourCovers, happyHourPrice } from './bar.rules.js';

/**
 * Bar till helpers (pure). The server is the authority on prices: these only preview what a new round will cost
 * with the happy hours that are live right now, and describe a tab for the rail.
 */

/** Price a draft line would get now: the lowest live happy-hour price for it, or its list price. */
export function previewLinePrice(line, liveRules = []) {
  let best = null;
  for (const r of liveRules) {
    if (!happyHourCovers(r, line)) continue;
    const p = happyHourPrice(r, line.priceCents);
    if (p < line.priceCents && (!best || p < best.priceCents)) best = { priceCents: p, rule: r };
  }
  return best ? { priceCents: best.priceCents, regularCents: line.priceCents, note: `Happy hour: ${best.rule.name}` } : { priceCents: line.priceCents, regularCents: null, note: null };
}

/** Share of the tab limit used (0–100+), and the tone for its bar. */
export function limitUse(totalCents, limitCents, addingCents = 0) {
  if (!limitCents) return null;
  const used = Math.round(((Number(totalCents) + Number(addingCents)) / Number(limitCents)) * 100);
  return { percent: used, over: used > 100, tone: used > 100 ? 'red' : used >= 80 ? 'amber' : 'green' };
}

/** Sort and filter tabs for the rail: search by name / number / card, held tabs last, then oldest first. */
export function railTabs(tabs = [], q = '') {
  const s = q.trim().toLowerCase();
  const hit = (t) => !s || [t.name, t.number, t.cardOnFile, t.customerName].some((v) => v && String(v).toLowerCase().includes(s));
  return tabs.filter(hit).sort((a, b) => (a.status === 'HELD') - (b.status === 'HELD') || new Date(a.openedAt) - new Date(b.openedAt));
}

/** "12 min", "1 h 05", for the time since the last round. */
export function since(d, now = Date.now()) {
  if (!d) return '';
  const m = Math.max(0, Math.floor((now - new Date(d).getTime()) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Lines of a draft round for the API (happy-hour price is set by the server). */
export const roundLines = (draft) => draft.map((d) => ({ productId: d.productId, variantId: d.variantId || undefined, modifierIds: d.modifierIds, quantity: d.quantity, notes: d.notes || undefined }));
