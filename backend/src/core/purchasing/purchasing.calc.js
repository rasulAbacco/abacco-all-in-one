/**
 * Purchase order money maths (pure, unit-tested). Amounts are integer cents; quantities up to 3 decimals.
 * Line: total = qty × unit cost; GST = total × rate%. PO: subtotal = Σ totals, tax = Σ GST, total = subtotal + tax.
 */
export const round3 = (n) => Math.round(Number(n) * 1000) / 1000;

export function lineAmounts({ quantity, unitCostCents, taxRate = 0 }) {
  const totalCents = Math.round(Number(quantity) * Number(unitCostCents));
  const taxCents = Math.round((totalCents * Number(taxRate)) / 100);
  return { totalCents, taxCents };
}

export function poTotals(lines) {
  const subtotalCents = lines.reduce((s, l) => s + Number(l.totalCents), 0);
  const taxCents = lines.reduce((s, l) => s + Number(l.taxCents || 0), 0);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

/** Quantity still to receive on a PO line (never negative). */
export const remainingQty = (line) => Math.max(0, round3(Number(line.quantity) - Number(line.receivedQty || 0)));

/** 'received' when every line is fully in, 'partial' when anything is in, otherwise unchanged. */
export function receiveStatus(lines, current) {
  if (lines.every((l) => remainingQty(l) === 0)) return 'received';
  if (lines.some((l) => Number(l.receivedQty) > 0)) return 'partial';
  return current;
}
