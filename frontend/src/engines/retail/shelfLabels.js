import { money } from '../../shared/utils/format.js';

/** EAN-13 / UPC-A bar patterns (L, G, R codes) and the first-digit parity table. */
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** Bit string for an EAN-13 (a 12-digit UPC-A is printed as EAN-13 with a leading 0); null if not a valid length. */
export function ean13Bits(code) {
  let c = String(code || '').trim();
  if (/^\d{12}$/.test(c)) c = `0${c}`;
  if (!/^\d{13}$/.test(c)) return null;
  const d = c.split('').map(Number);
  let bits = '101';
  for (let i = 1; i <= 6; i += 1) bits += (PARITY[d[0]][i - 1] === 'L' ? L : G)[d[i]];
  bits += '01010';
  for (let i = 7; i <= 12; i += 1) bits += R[d[i]];
  return `${bits}101`;
}

/** Inline SVG barcode (EAN-13 / UPC-A), or null when the code is not a retail barcode (SKU, PLU). */
export function barcodeSvg(code, { height = 34, module = 1.4 } = {}) {
  const bits = ean13Bits(code);
  if (!bits) return null;
  let x = 0; let rects = '';
  for (const b of bits) { if (b === '1') rects += `<rect x="${x.toFixed(2)}" y="0" width="${module}" height="${height}"/>`; x += module; }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${x.toFixed(1)}" height="${height}" viewBox="0 0 ${x.toFixed(1)} ${height}" fill="#000">${rects}</svg>`;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Printable shelf labels (A4/Letter sheet, 3 per row): name, big price, unit price for weighed items, barcode.
 * products: [{ name, priceCents, soldByWeight, unit, barcode, sku, plu, attributes }]
 */
export function shelfLabelsHtml(products, { currency, businessName = '' } = {}) {
  const cards = products.map((p) => {
    const svg = barcodeSvg(p.barcode);
    const code = p.barcode || p.sku || (p.plu ? `PLU ${p.plu}` : '');
    const per = p.soldByWeight ? ` / ${esc(p.unit)}` : '';
    const tags = [p.attributes?.organic && 'Organic', p.attributes?.local && 'Local', p.attributes?.origin && `Origin: ${esc(p.attributes.origin)}`, p.attributes?.aisle && `Aisle ${esc(p.attributes.aisle)}`].filter(Boolean).join(' · ');
    return `<div class="l"><div class="n">${esc(p.name)}</div><div class="p">${esc(money(p.priceCents, currency))}<small>${per}</small></div>${tags ? `<div class="t">${tags}</div>` : ''}<div class="b">${svg || ''}<div class="c">${esc(code)}</div></div></div>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Shelf labels</title><style>
    @page { margin: 8mm; } body { font: 11px/1.3 Inter, -apple-system, "Segoe UI", Roboto, sans-serif; color: #000; margin: 0; }
    .g { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; } h1 { font-size: 10px; color: #555; margin: 0 0 2mm; }
    .l { border: 1px dashed #999; border-radius: 2mm; padding: 2.5mm 3mm; height: 32mm; display: flex; flex-direction: column; break-inside: avoid; }
    .n { font-weight: 600; font-size: 12px; } .p { font-size: 26px; font-weight: 800; letter-spacing: -.5px; } .p small { font-size: 12px; font-weight: 500; }
    .t { font-size: 9px; color: #333; } .b { margin-top: auto; } .c { font: 9px ui-monospace, monospace; }
  </style></head><body><h1>${esc(businessName)} · shelf labels</h1><div class="g">${cards}</div></body></html>`;
}
