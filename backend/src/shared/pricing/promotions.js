/**
 * Abacco promotions engine — pure, integer cents. Shared verbatim by backend (authoritative, runs on every reprice)
 * and frontend (instant till preview, also offline): frontend/src/shared/utils/promotions.js is a copy kept identical
 * by scripts/sync-shared.js (a test checks it).
 *
 * Promotion types
 *   TPR        temporary price reduction: sale price per unit (priceCents) or percentOff, on the listed items/categories
 *   MEMBER     member price: like TPR, only when a customer (loyalty member) is on the bill
 *   BOGO       buy `buyQty`, get `getQty` at percentOff (100 = free); in each group the cheapest units get the discount
 *   MIX_MATCH  any `buyQty` units of the listed items for priceCents together (e.g. 3 for $5)
 *
 * Rules
 *   1. Each line gets at most one price promotion (TPR / MEMBER): the lowest price wins.
 *   2. Quantity deals (BOGO / MIX_MATCH) then work on whole units at that price; each unit is used by one deal at
 *      most and the deal saving the customer most is applied first. Weighed items only take price promotions.
 *   3. A promotion never makes a line negative, and never raises a price.
 */
import { allocate } from './pricing.js';

export const PROMOTION_TYPES = ['TPR', 'MEMBER', 'BOGO', 'MIX_MATCH'];

const ids = (v) => (Array.isArray(v) ? v.map(String) : []);
const time = (d) => (d ? new Date(d).getTime() : null);

/** Active and inside its date window (start inclusive, end exclusive). */
export function isPromotionLive(p, now = new Date()) {
  if (!p || p.isActive === false) return false;
  const t = new Date(now).getTime();
  const s = time(p.startsAt); const e = time(p.endsAt);
  return (s === null || t >= s) && (e === null || t < e);
}

export function promotionCovers(p, line) {
  if (!line?.productId) return false;
  const products = ids(p.productIds); const categories = ids(p.categoryIds);
  if (!products.length && !categories.length) return false;
  return products.includes(String(line.productId)) || (!!line.categoryId && categories.includes(String(line.categoryId)));
}

/** Short shelf/receipt text, e.g. "Buy 1 get 1 free", "3 for $5.00", "Sale $2.49", "Member 10% off". */
export function describePromotion(p, money = (c) => (Number(c) / 100).toFixed(2)) {
  const pct = Number(p.percentOff || 0);
  if (p.type === 'BOGO') return pct >= 100 ? `Buy ${p.buyQty} get ${p.getQty} free` : `Buy ${p.buyQty} get ${p.getQty} ${pct}% off`;
  if (p.type === 'MIX_MATCH') return `${p.buyQty} for ${money(p.priceCents)}`;
  const what = p.priceCents !== null && p.priceCents !== undefined ? money(p.priceCents) : `${pct}% off`;
  return p.type === 'MEMBER' ? `Member ${what}` : `Sale ${what}`;
}

function salePrice(p, unit) {
  if (p.priceCents !== null && p.priceCents !== undefined && p.priceCents !== '') return Math.min(unit, Math.max(0, Math.round(Number(p.priceCents))));
  const pct = Math.min(100, Math.max(0, Number(p.percentOff || 0)));
  return Math.max(0, unit - Math.round((unit * pct) / 100));
}

/** Saving of one quantity deal on the free units (sorted by price, highest first). Returns { saving, uses: [{i, cents}] }. */
function evaluateDeal(p, units) {
  const n = units.length;
  const buy = Math.max(1, Math.floor(Number(p.buyQty || 1)));
  if (p.type === 'BOGO') {
    const get = Math.max(1, Math.floor(Number(p.getQty || 1)));
    const pct = Math.min(100, Math.max(0, Number(p.percentOff ?? 100)));
    const groups = Math.floor(n / (buy + get));
    if (!groups || !pct) return null;
    const taken = units.slice(0, groups * (buy + get));
    const free = taken.slice(-groups * get); // the cheapest units of the deal get the discount
    const per = free.map((u) => Math.round((u.price * pct) / 100));
    const saving = per.reduce((a, b) => a + b, 0);
    return saving > 0 ? { saving, taken, credits: free.map((u, k) => ({ i: u.i, cents: per[k] })) } : null;
  }
  if (p.type === 'MIX_MATCH') {
    const price = Math.max(0, Math.round(Number(p.priceCents || 0)));
    const taken = []; const credits = []; let saving = 0;
    for (let g = 0; g + buy <= n; g += buy) {
      const group = units.slice(g, g + buy);
      const sum = group.reduce((a, u) => a + u.price, 0);
      if (sum <= price) break; // sorted high → low: later groups save even less
      const off = sum - price;
      const shares = allocate(off, group.map((u) => u.price));
      group.forEach((u, k) => { credits.push({ i: u.i, cents: shares[k] }); });
      taken.push(...group); saving += off;
    }
    return saving > 0 ? { saving, taken, credits } : null;
  }
  return null;
}

/**
 * @param {Array<{productId?:string, categoryId?:string, quantity:number, unitPriceCents:number, soldByWeight?:boolean}>} lines
 * @param {Array<object>} promotions  Promotion rows (any extra fields ignored)
 * @param {{now?:Date|string, member?:boolean}} [opts]
 * @returns {{ lineDiscountCents:number[], lineLabels:string[][], applied:Array<{id:string,name:string,type:string,label:string,savingsCents:number}>, totalCents:number }}
 */
export function applyPromotions(lines = [], promotions = [], { now = new Date(), member = false } = {}) {
  const live = (promotions || []).filter((p) => PROMOTION_TYPES.includes(p.type) && isPromotionLive(p, now) && (p.type !== 'MEMBER' || member));
  const off = lines.map(() => 0);
  const labels = lines.map(() => []);
  const applied = new Map();
  const credit = (p, i, cents) => {
    if (cents <= 0) return;
    off[i] += cents;
    if (!labels[i].includes(p.name)) labels[i].push(p.name);
    const a = applied.get(p.id) || { id: p.id, name: p.name, type: p.type, label: describePromotion(p), savingsCents: 0 };
    a.savingsCents += cents;
    applied.set(p.id, a);
  };
  const unit = lines.map((l) => Math.max(0, Math.round(Number(l.unitPriceCents || 0))));

  // 1) Price promotions: best (lowest) price per line.
  lines.forEach((l, i) => {
    const qty = Number(l.quantity || 0);
    if (qty <= 0) return;
    let best = null; let bestUnit = unit[i];
    for (const p of live) {
      if ((p.type === 'TPR' || p.type === 'MEMBER') && promotionCovers(p, l)) {
        const u = salePrice(p, unit[i]);
        if (u < bestUnit) { bestUnit = u; best = p; }
      }
    }
    if (best) { credit(best, i, Math.round((unit[i] - bestUnit) * qty)); unit[i] = bestUnit; }
  });

  // 2) Quantity deals on whole units, best saving first, each unit used once.
  const used = lines.map(() => 0);
  const deals = live.filter((p) => p.type === 'BOGO' || p.type === 'MIX_MATCH');
  for (let guard = 0; guard < 100 && deals.length; guard += 1) {
    let best = null;
    for (const p of deals) {
      const units = [];
      lines.forEach((l, i) => {
        const qty = Number(l.quantity || 0);
        if (l.soldByWeight || !Number.isInteger(qty) || qty <= 0 || !promotionCovers(p, l)) return;
        for (let k = used[i]; k < qty; k += 1) units.push({ i, price: unit[i] });
      });
      units.sort((a, b) => b.price - a.price || a.i - b.i);
      const r = evaluateDeal(p, units);
      if (r && (!best || r.saving > best.r.saving)) best = { p, r };
    }
    if (!best) break;
    for (const u of best.r.taken) used[u.i] += 1;
    const byLine = new Map();
    for (const c of best.r.credits) byLine.set(c.i, (byLine.get(c.i) || 0) + c.cents);
    for (const [i, cents] of byLine) credit(best.p, i, cents);
  }

  // Never more than the line itself.
  lines.forEach((l, i) => { off[i] = Math.min(off[i], Math.max(0, Math.round(Math.round(Number(l.unitPriceCents || 0)) * Number(l.quantity || 0)))); });
  const list = [...applied.values()];
  return { lineDiscountCents: off, lineLabels: labels, applied: list, totalCents: off.reduce((a, b) => a + b, 0) };
}
