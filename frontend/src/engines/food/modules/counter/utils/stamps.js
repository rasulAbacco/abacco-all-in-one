/** Stamp card display: filled / empty dots for the current card and how many free drinks are waiting. */
export function stampProgress(stamps = 0, required = 9) {
  const n = Math.max(0, Number(stamps) || 0);
  const req = Math.max(1, Number(required) || 9);
  const rewards = Math.floor(n / req);
  return { rewards, onCard: rewards ? req : n % req, required: req, toNext: rewards ? 0 : req - (n % req) };
}

/** Draft → API lines + the reward request (index of the free drink in the lines sent). */
export function linesWithReward(draft) {
  const lines = draft.map((d) => ({ productId: d.productId, variantId: d.variantId || undefined, quantity: d.quantity, modifierIds: d.modifierIds, notes: d.notes || undefined }));
  const i = draft.findIndex((d) => d.reward);
  return { lines, stampReward: i >= 0 ? { lineIndex: i } : undefined };
}

/** Rebuilds a usual / last-order line against today's menu: null if the item, size or an option is gone. */
export function usualToDraft(line, products) {
  const p = products.find((x) => x.id === line.productId);
  if (!p || p.isAvailable === false) return null;
  const variant = line.variantId ? (p.variants || []).find((v) => v.id === line.variantId) : null;
  if (line.variantId && !variant) return null;
  const mods = (p.modifierGroups || []).flatMap((g) => g.modifiers || []);
  const chosen = (line.modifierIds || []).map((id) => mods.find((m) => m.id === id));
  if (chosen.some((m) => !m)) return null;
  return { product: p, variant, modifiers: chosen, quantity: Math.max(1, Math.round(line.quantity || 1)), notes: line.notes || '' };
}
