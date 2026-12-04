/**
 * Barcode helpers (from the FreshFlow reference): wrapper stripping, GS1 check digits,
 * UPC-A ⇄ EAN-13 equivalence, and price-embedded scale labels (prefix 2).
 */
export function normalizeBarcode(raw, { prefix = '', suffix = '' } = {}) {
  // eslint-disable-next-line no-control-regex
  let value = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (prefix && value.startsWith(prefix)) value = value.slice(prefix.length);
  if (suffix && value.endsWith(suffix)) value = value.slice(0, -suffix.length);
  return value.trim();
}

export function gs1CheckDigit(digitsWithoutCheck) {
  const d = String(digitsWithoutCheck);
  let sum = 0;
  for (let i = 0; i < d.length; i += 1) sum += (d.charCodeAt(d.length - 1 - i) - 48) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

export function isValidGs1(code) {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  return gs1CheckDigit(code.slice(0, -1)) === Number(code.at(-1));
}

/** All stored forms that should match a scan (UPC-A 12 ⇄ EAN-13 with a leading 0). */
export function barcodeCandidates(code) {
  const c = normalizeBarcode(code);
  const out = new Set([c]);
  if (/^\d{12}$/.test(c)) out.add(`0${c}`);
  if (/^0\d{12}$/.test(c)) out.add(c.slice(1));
  return [...out];
}

/**
 * Random-weight / price-embedded labels: 2 + PLU(5) + price(5, cents) + check (EAN-13).
 * Returns { plu, priceCents } or null.
 */
export function parseScaleLabel(code) {
  const c = normalizeBarcode(code);
  if (!/^2\d{12}$/.test(c)) return null;
  return { plu: c.slice(1, 6), priceCents: Number(c.slice(7, 12)) };
}
