/** Category colours: "#RGB" / "#RRGGBB" from config or user input → CSS colours with a fallback. */
export const FALLBACK_COLOR = '#3FA34D';

export function normalizeHex(hex) {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return `#${h.toUpperCase()}`;
}

/** rgba() of a hex colour at an alpha, e.g. tint('#0EA5E9', 0.1) for soft backgrounds. */
export function tint(hex, alpha = 1) {
  const h = (normalizeHex(hex) || FALLBACK_COLOR).slice(1);
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export const solid = (hex) => normalizeHex(hex) || FALLBACK_COLOR;

/** Preset swatches offered when picking a category colour. */
export const CATEGORY_SWATCHES = ['#0EA5E9', '#16A34A', '#DC2626', '#65A30D', '#B91C1C', '#CA8A04', '#92400E', '#EA580C', '#D97706', '#22C55E', '#DB2777', '#2563EB', '#7C3AED', '#0D9488', '#475569'];
