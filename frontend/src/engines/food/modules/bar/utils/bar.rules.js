/**
 * Pub & bar rules — pure functions, integer cents and millilitres. Shared verbatim by the backend (authoritative:
 * happy-hour prices are set on the server when a drink is ordered) and the frontend (till preview, stock screens):
 * frontend/src/engines/food/modules/bar/utils/bar.rules.js is a copy kept identical by scripts/sync-shared.js.
 *
 * Happy hour: days are 0 (Sunday) … 6 (Saturday); start / end are "HH:MM" in the business time zone. An end at or
 * before the start runs past midnight (22:00–01:00 belongs to the day it starts). kind:
 *   PERCENT     value % off the item price
 *   AMOUNT_OFF  value cents off each item
 *   FIXED       the item sells for value cents (never raises a price)
 * When several happy hours cover one drink, the lowest price wins. Modifiers (mixers, extra shots) stay full price.
 *
 * Measures: bottles and kegs are stocked in litres (unit "l", 1 ml precision), with their size on the product
 * (attributes.bar = { container: 'bottle' | 'keg' | 'can', sizeMl }). Pours come off through recipes.
 */
export const HAPPY_HOUR_KINDS = ['PERCENT', 'AMOUNT_OFF', 'FIXED'];
export const CONTAINERS = ['bottle', 'keg', 'can', 'box'];
const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const ids = (v) => (Array.isArray(v) ? v.map(String) : []);
export const toMinutes = (hhmm) => {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Day of the week (0–6) and minutes after midnight of `now` in time zone `tz`. */
export function localClock(now = new Date(), tz = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'UTC', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now));
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return { day: WEEKDAYS[get('weekday')], minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')) };
}

/** Switched on, today is one of its days and the time is inside its window (start inclusive, end exclusive). */
export function isHappyHourLive(rule, now = new Date(), tz = 'UTC') {
  if (!rule || rule.isActive === false) return false;
  const start = toMinutes(rule.startTime); const end = toMinutes(rule.endTime);
  if (start === null || end === null) return false;
  const days = (Array.isArray(rule.days) ? rule.days : []).map(Number);
  const { day, minutes } = localClock(now, tz);
  if (end > start) return days.includes(day) && minutes >= start && minutes < end;
  // Overnight (or all day when start = end): the part after midnight belongs to the day before.
  if (days.includes(day) && minutes >= start) return true;
  return days.includes((day + 6) % 7) && minutes < end;
}

export function happyHourCovers(rule, line) {
  if (!line?.productId) return false;
  const products = ids(rule.productIds); const categories = ids(rule.categoryIds);
  return products.includes(String(line.productId)) || (!!line.categoryId && categories.includes(String(line.categoryId)));
}

/** Happy-hour price of one unit (never below 0, never above the regular price). */
export function happyHourPrice(rule, unitCents) {
  const unit = Math.max(0, Math.round(Number(unitCents) || 0));
  const v = Number(rule.value) || 0;
  if (rule.kind === 'FIXED') return Math.min(unit, Math.max(0, Math.round(v)));
  if (rule.kind === 'AMOUNT_OFF') return Math.max(0, unit - Math.round(v));
  return Math.max(0, unit - Math.round((unit * Math.min(100, Math.max(0, v))) / 100));
}

/** Best live happy hour for a line: { rule, priceCents } with the lowest price below the regular one, or null. */
export function bestHappyHour(rules, line, now = new Date(), tz = 'UTC') {
  let best = null;
  for (const r of rules || []) {
    if (!isHappyHourLive(r, now, tz) || !happyHourCovers(r, line)) continue;
    const price = happyHourPrice(r, line.unitPriceCents);
    if (price < Number(line.unitPriceCents) && (!best || price < best.priceCents)) best = { rule: r, priceCents: price };
  }
  return best;
}

/** "50% off", "$2.00 off", "$5.00" and the window, e.g. "Mon–Fri 16:00–19:00". */
export function describeHappyHour(rule, money = (c) => `$${(Number(c) / 100).toFixed(2)}`) {
  const v = Number(rule.value) || 0;
  const deal = rule.kind === 'FIXED' ? `${money(v)} each` : rule.kind === 'AMOUNT_OFF' ? `${money(v)} off` : `${v}% off`;
  return `${deal} · ${describeDays(rule.days)} ${rule.startTime}–${rule.endTime}`;
}

export function describeDays(days) {
  const d = [...new Set((days || []).map(Number))].filter((x) => x >= 0 && x <= 6).sort();
  if (d.length === 7) return 'Every day';
  if (d.join() === '1,2,3,4,5') return 'Mon–Fri';
  if (d.join() === '0,6') return 'Weekends';
  return d.map((x) => DAY_NAMES[x]).join(', ') || 'No days';
}

/** Container size of a stocked bottle / keg product, or null. */
export function containerOf(product) {
  const bar = product?.attributes?.bar;
  const size = Number(bar?.sizeMl);
  return bar && size > 0 ? { container: CONTAINERS.includes(bar.container) ? bar.container : 'bottle', sizeMl: size } : null;
}

const ml = (litres) => Math.round(Number(litres || 0) * 1000);
export const litresToMl = ml;
export const mlToLitres = (m) => Math.round(Number(m || 0)) / 1000;

/** Stock in litres → { full, partialMl, ml } containers of sizeMl, e.g. 2.1 l of 700 ml bottles → 3 full + 0 ml. */
export function splitContainers(litres, sizeMl) {
  const total = ml(litres);
  if (!(sizeMl > 0)) return { full: 0, partialMl: total, ml: total };
  const full = total > 0 ? Math.floor(total / sizeMl) : 0;
  return { full, partialMl: total - full * sizeMl, ml: total };
}

/** "3 bottles + 420 ml", "1 keg + 12.3 l", "Empty". */
export function describeStock(litres, sizeMl, container = 'bottle') {
  const { full, partialMl, ml: total } = splitContainers(litres, sizeMl);
  if (total < 0) return `${formatMl(total)} (below zero)`;
  if (!total) return 'Empty';
  const parts = [];
  if (full) parts.push(`${full} ${container}${full === 1 ? '' : 's'}`);
  if (partialMl) parts.push(formatMl(partialMl));
  return parts.join(' + ');
}

export function formatMl(m) {
  const v = Math.round(Number(m) || 0);
  return Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10} l` : `${v} ml`;
}

/** Shelf count → millilitres: full containers plus the open one, as ml or as tenths of the container (0–10). */
export function countedMl({ full = 0, partialMl, partialTenths }, sizeMl) {
  const open = partialMl !== undefined && partialMl !== null && partialMl !== '' ? Number(partialMl) : (Number(partialTenths || 0) / 10) * sizeMl;
  return Math.max(0, Math.round(Number(full || 0) * sizeMl + Math.min(open, sizeMl)));
}

/** Pours per container and cost per pour, e.g. a 700 ml bottle at $21 → 28 pours of 25 ml at 75 c. */
export function pourMaths(sizeMl, pourMl, containerCostCents) {
  if (!(sizeMl > 0) || !(pourMl > 0)) return { pours: 0, costCents: 0 };
  return { pours: Math.floor(sizeMl / pourMl), costCents: Math.round((Number(containerCostCents || 0) * pourMl) / sizeMl) };
}

/** Pour cost %: what the pour costs as a share of its net price (bars aim for roughly 18–24 %). */
export const pourCostPercent = (costCents, priceCents) => (Number(priceCents) > 0 ? Math.round((Number(costCents) / Number(priceCents)) * 1000) / 10 : null);
