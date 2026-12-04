/** Same maths as the server (backend core/purchasing/purchasing.calc.js): integer cents, tax (GST in India) per line. */
export const round3 = (n) => Math.round(Number(n) * 1000) / 1000;

export function lineAmounts({ quantity, unitCostCents, taxRate = 0 }) {
  const q = Number(quantity) || 0;
  const totalCents = Math.round(q * (Number(unitCostCents) || 0));
  const taxCents = Math.round((totalCents * (Number(taxRate) || 0)) / 100);
  return { totalCents, taxCents };
}

export function poTotals(lines) {
  const subtotalCents = lines.reduce((s, l) => s + l.totalCents, 0);
  const taxCents = lines.reduce((s, l) => s + l.taxCents, 0);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

/** Tax grouped by rate, for the totals box and the printed PO ("Tax 8%: $4.50"; "GST 5%: ₹450" in India). */
export function taxByRate(lines) {
  const m = new Map();
  for (const l of lines) if (Number(l.taxRate) > 0) m.set(Number(l.taxRate), (m.get(Number(l.taxRate)) || 0) + l.taxCents);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([rate, cents]) => ({ rate, cents }));
}
