/**
 * ESC/POS command builder (Epson-compatible; works with most 58/80 mm thermal printers).
 * Pure functions returning Buffers so the layout is unit-testable without a printer.
 */
const ESC = 0x1b;
const GS = 0x1d;

export const CMD = {
  init: Buffer.from([ESC, 0x40]),
  alignLeft: Buffer.from([ESC, 0x61, 0]),
  alignCenter: Buffer.from([ESC, 0x61, 1]),
  boldOn: Buffer.from([ESC, 0x45, 1]),
  boldOff: Buffer.from([ESC, 0x45, 0]),
  doubleOn: Buffer.from([GS, 0x21, 0x11]),
  doubleOff: Buffer.from([GS, 0x21, 0x00]),
  cut: Buffer.from([GS, 0x56, 0x42, 0x03]), // feed 3 lines + partial cut
  // Pulse drawer pin 2 for 50 ms on / 500 ms off (ESC p m t1 t2).
  drawer: Buffer.from([ESC, 0x70, 0x00, 0x19, 0xfa]),
};

/** Printers only know a small code page; replace anything outside printable ASCII. */
export const ascii = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
const line = (s = '') => Buffer.from(`${ascii(s)}\n`, 'ascii');

/** Left text + right text on one line, truncating the left side to fit the paper. */
export function columns(left, right, width) {
  const r = ascii(right);
  const l = ascii(left).slice(0, Math.max(0, width - r.length - 1));
  return `${l}${' '.repeat(Math.max(1, width - l.length - r.length))}${r}`;
}

const qty = (q) => String(Math.round(Number(q) * 1000) / 1000);

export function money(cents, currency = 'USD') {
  const n = Number(cents || 0) / 100;
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n); } catch { return n.toFixed(2); }
}

/** Customer receipt from the order shape the API returns (totals in integer cents). */
export function receipt({ order, business = {} }, { width = 42 } = {}) {
  const cur = business.currency || 'USD';
  const parts = [CMD.init, CMD.alignCenter, CMD.boldOn, CMD.doubleOn, line(business.businessName || business.name || ''), CMD.doubleOff, CMD.boldOff];
  if (business.settings?.receiptHeader) parts.push(line(business.settings.receiptHeader));
  parts.push(line(`${order.number || 'OFFLINE'}  ${new Date(order.closedAt || order.createdAt || Date.now()).toLocaleString('en-US')}`), CMD.alignLeft, line('-'.repeat(width)));
  for (const l of order.lines || []) {
    if (l.status && l.status !== 'ACTIVE') continue;
    const amount = l.lineSubtotalCents ?? l.totalCents ?? Math.round(Number(l.unitPriceCents || 0) * Number(l.quantity));
    parts.push(line(columns(`${qty(l.quantity)} x ${l.name}`, money(amount, cur), width)));
    for (const m of l.modifiers || []) parts.push(line(`   + ${m.name}`));
  }
  parts.push(line('-'.repeat(width)));
  parts.push(line(columns('Subtotal', money(order.subtotalCents, cur), width)));
  const discount = order.discountTotalCents ?? (Number(order.lineDiscountCents || 0) + Number(order.billDiscountCents || 0));
  // Each promotion or coupon on its own line (what the customer got and why); any other markdown prints as Discount.
  const deals = (order.promotions || []).filter((d) => Number(d.savingsCents) > 0);
  let dealCents = 0;
  for (const d of deals) { dealCents += Number(d.savingsCents); parts.push(line(columns(String(d.kind === 'coupon' ? `Coupon ${d.code}` : (d.name || d.label || 'Promotion')).slice(0, width - 12), `-${money(d.savingsCents, cur)}`, width))); }
  if (discount - dealCents > 0) parts.push(line(columns('Discount', `-${money(discount - dealCents, cur)}`, width)));
  if (Number(order.serviceChargeCents)) parts.push(line(columns('Service charge', money(order.serviceChargeCents, cur), width)));
  parts.push(line(columns('Tax', money(order.taxCents, cur), width)));
  parts.push(CMD.boldOn, line(columns('TOTAL', money(order.totalCents, cur), width)), CMD.boldOff);
  for (const p of order.payments || []) if (!['voided', 'refunded'].includes(String(p.status || '').toLowerCase())) parts.push(line(columns(String(p.method).toLowerCase(), money(p.amountCents, cur), width)));
  if (Number(order.changeCents)) parts.push(line(columns('Change', money(order.changeCents, cur), width)));
  if (discount > 0) parts.push(CMD.alignCenter, line(`You saved ${money(discount, cur)}`), CMD.alignLeft);
  if (business.settings?.receiptFooter) parts.push(CMD.alignCenter, line(business.settings.receiptFooter));
  parts.push(CMD.cut);
  return Buffer.concat(parts);
}

/** Kitchen ticket: big table/number, items with modifiers and notes, no prices. */
export function kitchenTicket({ ticket }, { width = 42 } = {}) {
  const parts = [CMD.init, CMD.alignCenter, CMD.boldOn, CMD.doubleOn, line(ticket.tableName ? `TABLE ${ticket.tableName}` : (ticket.orderType || 'ORDER')), CMD.doubleOff, line(`#${ticket.number}  ${ticket.orderNumber || ''}`), CMD.boldOff, CMD.alignLeft, line('-'.repeat(width))];
  if (ticket.priority) parts.push(CMD.boldOn, line('*** RUSH ***'), CMD.boldOff);
  for (const i of ticket.items || []) {
    parts.push(CMD.boldOn, CMD.doubleOn, line(`${Number(i.quantity)} ${i.name}`), CMD.doubleOff, CMD.boldOff);
    for (const m of i.modifiers || []) parts.push(line(`  + ${m.name || m}`));
    if (i.notes) parts.push(line(`  NOTE: ${i.notes}`));
  }
  parts.push(line('-'.repeat(width)), line(new Date().toLocaleTimeString('en-US')), CMD.cut);
  return Buffer.concat(parts);
}

/** Cup labels (counter service): one short label per drink with the call number and name, cut after each. */
export function cupLabels({ labels = [] }, { width = 42 } = {}) {
  const parts = [CMD.init];
  for (const l of labels) {
    parts.push(CMD.alignCenter, CMD.boldOn, CMD.doubleOn, line([l.callNumber ? `#${l.callNumber}` : null, l.name].filter(Boolean).join(' ') || 'ORDER'), CMD.doubleOff);
    parts.push(line(String(l.item || '').slice(0, width)), CMD.boldOff, CMD.alignLeft);
    if (l.options?.length) parts.push(line(`+ ${l.options.join(', ')}`.slice(0, width * 2)));
    if (l.notes) parts.push(line(`! ${l.notes}`.slice(0, width * 2)));
    const foot = [l.count > 1 ? `${l.index} of ${l.count}` : null, l.free ? 'FREE' : null, l.orderNumber].filter(Boolean).join('  ');
    if (foot) parts.push(CMD.alignCenter, line(foot), CMD.alignLeft);
    parts.push(CMD.cut);
  }
  return Buffer.concat(parts);
}
