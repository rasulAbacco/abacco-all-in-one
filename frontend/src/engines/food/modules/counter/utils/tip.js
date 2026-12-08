/**
 * Tip prompt maths (counter POS). Tips are taken on top of the bill: the payment screen collects bill + tip, and
 * the tip is then booked on one tender as tipCents (the server keeps the bill amount and the tip apart).
 */
export function tipChoices(billCents, percents = [10, 15, 20]) {
  return percents.filter((p) => p > 0).map((percent) => ({ percent, cents: Math.round((billCents * percent) / 100) }));
}

/**
 * Moves the tip out of the collected amounts onto one tender: the largest card / wallet tender if it can carry it,
 * otherwise the largest cash tender (whose tendered amount then excludes the tip, so change stays right).
 */
export function applyTip(tenders, tipCents) {
  const tip = Math.max(0, Math.round(tipCents || 0));
  if (!tip) return tenders.map((t) => ({ ...t }));
  const pickFrom = (list) => list.reduce((best, t) => (!best || t.amountCents > best.amountCents ? t : best), null);
  const nonCash = tenders.filter((t) => t.method !== 'CASH' && t.amountCents > tip);
  const target = pickFrom(nonCash) || pickFrom(tenders.filter((t) => t.method === 'CASH' && t.amountCents > tip));
  if (!target) throw new Error('The payment does not cover the tip.');
  return tenders.map((t) => {
    if (t !== target) return { ...t };
    const amountCents = t.amountCents - tip;
    return { ...t, amountCents, tipCents: tip, ...(t.method === 'CASH' ? { tenderedCents: amountCents } : {}) };
  });
}
