/** Tip from a preset percent of the bill (before tip), rounded to the cent. */
export const tipFromPercent = (baseCents, percent) => Math.round((Number(baseCents) * Number(percent)) / 100);

/**
 * The tender screen collects amount due + tip. The API wants the tip separately (tipCents on top of
 * amountCents), so carve the tip out of the tenders: card / wallet first, cash last. Each tender keeps at least
 * 1 cent so the API's positive-amount rule holds; any tip that cannot be carved goes on the last tender.
 */
export function allocateTip(tenders, tipCents) {
  let left = Math.max(0, Math.round(Number(tipCents) || 0));
  const out = tenders.map((t) => ({ ...t, tipCents: 0 }));
  const order = out.map((t, i) => i).sort((a, b) => (out[a].method === 'CASH') - (out[b].method === 'CASH'));
  for (const i of order) {
    if (!left) break;
    const take = Math.min(left, Math.max(0, out[i].amountCents - 1));
    out[i].amountCents -= take; out[i].tipCents += take; left -= take;
  }
  if (left && out.length) out[out.length - 1].tipCents += left;
  return out;
}

/** Card-type payments can have their tip adjusted after the fact (signed slip). */
export const TIP_ADJUSTABLE = ['CARD', 'MOBILE_WALLET', 'UPI'];
