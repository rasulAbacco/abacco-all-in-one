/**
 * Client-side cost preview while editing (the server recalculates with average stock cost on save).
 * lines: [{ quantity, wastePercent, unitCostCents }]
 */
export function previewCost(lines = [], yieldQty = 1, priceCents = 0) {
  const batch = lines.reduce((s, l) => s + Math.round(Number(l.quantity || 0) * (1 + Number(l.wastePercent || 0) / 100) * Number(l.unitCostCents || 0)), 0);
  const portion = Math.round(batch / (Number(yieldQty) > 0 ? Number(yieldQty) : 1));
  return { batchCostCents: batch, portionCostCents: portion, foodCostPercent: priceCents ? Math.round((portion / priceCents) * 10000) / 100 : null, marginCents: priceCents - portion };
}

/** Food-cost colour bands used across recipes and reports. */
export const costTone = (pct) => (pct === null || pct === undefined ? 'slate' : pct <= 30 ? 'green' : pct <= 38 ? 'amber' : 'red');
