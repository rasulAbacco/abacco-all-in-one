/** Display helpers. Money is always integer cents in data; format only at the edge. */
const fmtCache = new Map();
export function money(cents, currency = 'USD') {
  const key = currency;
  if (!fmtCache.has(key)) fmtCache.set(key, new Intl.NumberFormat(undefined, { style: 'currency', currency }));
  return fmtCache.get(key).format(Number(cents || 0) / 100);
}
export const qty = (n) => (Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(3).replace(/0+$/, ''));
export const dateTime = (d) => (d ? new Date(d).toLocaleString() : '');
export const date = (d) => (d ? new Date(d).toLocaleDateString() : '');
export const time = (d) => (d ? new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
export const toCentsInput = (s) => { const n = Math.round(parseFloat(String(s).replace(/[^0-9.-]/g, '')) * 100); return Number.isFinite(n) ? n : 0; };
export const pct = (n) => `${Math.round(Number(n || 0) * 10) / 10}%`;
export const minutesSince = (d) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000));
