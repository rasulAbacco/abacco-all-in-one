/**
 * Cup labels (stickers): one per drink, so the barista and the customer can tell cups apart.
 * Made-to-order lines only (the ones sent to the barista / kitchen); bottled drinks and pastries get none.
 * Each label: call number + name, the drink, its options and note, and "2 of 3" when the order has several cups.
 */
export function cupLabels(order, { callNumber, name } = {}) {
  const call = callNumber ?? order?.meta?.callout?.number ?? null;
  const who = name ?? order?.meta?.callout?.name ?? order?.customerName ?? null;
  const lines = (order?.lines || []).filter((l) => (l.status ?? 'ACTIVE') === 'ACTIVE' && (l.sentAt || l.kitchenStatus || l.made));
  const cups = [];
  for (const l of lines) {
    const units = Math.max(1, Math.round(Number(l.quantity) || 1));
    for (let i = 0; i < units; i += 1) cups.push({ item: l.name, options: (l.modifiers || []).map((m) => (typeof m === 'string' ? m : m.name)), notes: l.notes || null, free: !!l.compReason });
  }
  return cups.map((c, i) => ({ ...c, callNumber: call, name: who, orderNumber: order?.number || null, index: i + 1, count: cups.length }));
}

/** Labels → a printable document (same shape as server-built KOTs: browser print or the Device Bridge). */
export function labelsDocument(labels) {
  return {
    type: 'labels',
    lines: labels.flatMap((l) => [
      { text: [l.callNumber ? `#${l.callNumber}` : null, l.name].filter(Boolean).join('  ') || 'Order', bold: true, size: 2 },
      { text: l.item, bold: true },
      ...(l.options.length ? [{ text: l.options.join(', ') }] : []),
      ...(l.notes ? [{ text: `! ${l.notes}` }] : []),
      { text: [l.count > 1 ? `${l.index} of ${l.count}` : null, l.free ? 'FREE (stamp card)' : null, l.orderNumber].filter(Boolean).join(' · ') },
      { cut: true }, { divider: true },
    ]),
  };
}
