import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { EDITABLE, assertStatus, createOrderTx, orderRecords, ordersService, splitOrderTx } from '../../../core/orders/orders.service.js';
import { getTableTx } from '../tables/tables.service.js';
import { kitchenStatusForOrders, moveTicketsForLines, ticketLinesTx } from '../kitchen/kitchen.service.js';
import { orderingRepository as repo } from './ordering.repository.js';

const active = (o) => o.lines.filter((l) => l.status === 'ACTIVE');
const money = (c, cur = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(Number(c) / 100);

async function loadOrder(ctx, orderId) {
  const { data } = await ordersService.get(ctx, orderId);
  return data;
}

/** Equal shares of an amount that always add back up to the total (the first shares absorb the remainder). */
export function equalShares(totalCents, ways) {
  const base = Math.floor(totalCents / ways);
  const rest = totalCents - base * ways;
  return Array.from({ length: ways }, (_, i) => base + (i < rest ? 1 : 0));
}

/**
 * Restaurant ordering on top of core orders: course firing, repeat round, split by seat, equal split amounts
 * and the pre-bill (guest check). Core orders do the pricing, locking and kitchen hooks.
 */
/** Takeaway and delivery go to the kitchen first and are billed once served / delivered (Table View cards). */
export const KITCHEN_FIRST = ['TAKEAWAY', 'DELIVERY'];
/** Order channels of self-order screens (kiosk, table QR). */
const SELF_ORDER = ['kiosk', 'qr'];

export const orderingService = {
  /**
   * Running bills without a table, with their kitchen stage from the KDS: sent → accepted → preparing → ready →
   * served (delivered). Paid takeaway / delivery orders drop off once served; unpaid ones stay until billed.
   */
  activeOrders: (ctx) => withTenant(ctx, async (tx) => {
    const rows = await repo.activeOrders(tx, ctx, { kitchenFirstTypes: KITCHEN_FIRST, selfOrderChannels: SELF_ORDER, since: new Date(Date.now() - 24 * 3600000) });
    const stages = await kitchenStatusForOrders(tx, ctx, rows.map((o) => o.id));
    const data = [];
    for (const { lines, meta, ...o } of rows) {
      const kitchenStatus = stages.get(o.id) || null; // null: nothing went to a kitchen screen (not sent, or drinks only)
      if (o.status === 'PAID' && (!kitchenStatus || kitchenStatus === 'served')) continue;
      data.push({
        ...o, totalCents: Number(o.totalCents), paidCents: Number(o.paidCents), kitchenStatus,
        itemCount: Math.round(lines.reduce((n, l) => n + Number(l.quantity), 0) * 1000) / 1000,
        unsentCount: lines.filter((l) => !l.sentAt).length,
        // Pickup screen: the short order number of the day the customer is called by (takeaway / kiosk orders).
        callNumber: meta?.callout?.number ?? null,
        // Kiosk / table QR: where it came from, the guest's table tent and whether it is waiting to be paid at the counter.
        selfOrder: meta?.selfOrder ? { source: meta.selfOrder.source, tent: meta.selfOrder.tent ?? null, payAt: meta.selfOrder.payAt ?? null, device: meta.selfOrder.deviceName ?? null, upiClaimed: meta.selfOrder.payment?.provider === 'upi' && meta.selfOrder.payment?.status === 'claimed' } : null,
      });
    }
    return { data };
  }),

  /** Courses: which courses are held (not sent) and which were fired, for the POS course bar. */
  courses: async (ctx, orderId) => {
    const o = await loadOrder(ctx, orderId);
    const map = new Map();
    for (const l of active(o)) {
      const c = l.course ?? 0;
      const row = map.get(c) || { course: c, items: 0, held: 0, sent: 0 };
      row.items += 1; if (l.sentAt) row.sent += 1; else row.held += 1;
      map.set(c, row);
    }
    return { data: [...map.values()].sort((a, b) => a.course - b.course) };
  },

  /** Fire a course: sends every held line of that course to the kitchen (a new KOT round). Course 0 = no course. */
  fireCourse: async (ctx, orderId, { course }) => {
    const o = await loadOrder(ctx, orderId);
    const held = active(o).filter((l) => !l.sentAt && (l.course ?? 0) === course);
    if (!held.length) throw new BusinessRuleError(course ? `Nothing is held for course ${course}.` : 'Nothing is waiting to be sent.', 'NOTHING_TO_SEND');
    return ordersService.send(ctx, orderId, { lineIds: held.map((l) => l.id) });
  },

  /** Repeat round: re-orders the chosen lines (default: the last sent round) with the same options and notes. */
  repeatRound: async (ctx, orderId, { lineIds, send }) => {
    const o = await loadOrder(ctx, orderId);
    const sent = active(o).filter((l) => l.sentAt);
    let source;
    if (lineIds) {
      source = active(o).filter((l) => lineIds.includes(l.id));
      if (source.length !== lineIds.length) throw new NotFoundError('Order line');
    } else {
      const last = sent.reduce((m, l) => (new Date(l.sentAt) > m ? new Date(l.sentAt) : m), new Date(0));
      source = sent.filter((l) => new Date(l.sentAt).getTime() === last.getTime());
    }
    if (!source.length) throw new BusinessRuleError('There is no earlier round to repeat.', 'NOTHING_TO_REPEAT');
    const lines = source.map((l) => ({
      ...(l.productId ? { productId: l.productId, variantId: l.variantId } : { name: l.name, priceOverrideCents: Number(l.unitPriceCents) }),
      quantity: Number(l.quantity), modifierIds: (Array.isArray(l.modifiers) ? l.modifiers : []).map((m) => m.id).filter(Boolean),
      notes: l.notes || undefined, seat: l.seat ?? undefined, course: l.course ?? undefined, stationId: l.stationId ?? undefined,
    }));
    return ordersService.addLines(ctx, orderId, { lines, sendToKitchen: send });
  },

  /**
   * Move items (or a whole KOT) from this bill to another table, in one transaction. The target table's open
   * bill takes the items; a free table gets a new bill. Kitchen tickets follow the items. Bills with payments
   * cannot move items (the money already taken belongs to this bill). Moving every item = use table transfer.
   */
  moveItems: (ctx, orderId, { toTableId, lineIds, ticketId }) => withTenant(ctx, async (tx) => {
    const source = await orderRecords.getForUpdate(tx, ctx, orderId);
    if (!source) throw new NotFoundError('Order');
    assertStatus(source, EDITABLE, 'move items');
    if (Number(source.paidCents) > 0) throw new BusinessRuleError('This bill has payments, so items cannot be moved off it.', 'ORDER_HAS_PAYMENTS');
    const live = active(source);
    let ids = lineIds || [];
    let ticketNumber = null;
    if (ticketId) {
      const ticket = await ticketLinesTx(tx, ctx, source.id, ticketId);
      ticketNumber = ticket.number;
      ids = [...new Set([...ids, ...ticket.lineIds])];
    }
    const moving = live.filter((l) => ids.includes(l.id));
    if (!moving.length || moving.length !== ids.length) throw new NotFoundError('Order line');
    if (moving.length === live.length) throw new BusinessRuleError('That is every item on the bill: move the whole table instead.', 'MOVE_ALL_ITEMS');
    const table = await getTableTx(tx, ctx, toTableId);
    if (table.id === source.tableId) throw new BusinessRuleError('The items are already on this table.', 'MOVE_SAME_TABLE');
    let target;
    if (table.currentOrderId) {
      target = await orderRecords.getForUpdate(tx, ctx, table.currentOrderId);
      assertStatus(target, EDITABLE, 'take moved items');
    } else {
      ({ order: target } = await createOrderTx(tx, ctx, { orderType: 'DINE_IN', channel: 'pos', tableId: table.id, guests: 1, lines: [], extraChargesCents: 0, meta: { movedFrom: source.number } }));
    }
    await orderRecords.moveLines(tx, ctx, moving.map((l) => l.id), target.id);
    const tickets = await moveTicketsForLines(tx, ctx, source, target, moving.map((l) => l.id), table.name);
    await orderRecords.reprice(tx, ctx, source.id);
    await orderRecords.reprice(tx, ctx, target.id);
    await writeAudit(tx, ctx, 'order.items.moved', { entity: 'order', entityId: source.id, meta: { to: target.number, toTable: table.name, lines: moving.length, ticket: ticketNumber, tickets } });
    await emitEvent(tx, ctx, 'order.updated', { orderId: source.id, tableId: source.tableId });
    await emitEvent(tx, ctx, 'order.updated', { orderId: target.id, tableId: table.id });
    return { data: { source: await orderRecords.get(tx, ctx, source.id), target: await orderRecords.get(tx, ctx, target.id), movedTickets: tickets } };
  }),

  /** Split by seat: one new bill per seat number (seat 0 / no seat stays on the original bill). One transaction. */
  splitBySeat: (ctx, orderId) => withTenant(ctx, async (tx) => {
    const { data: o } = await ordersService.get(ctx, orderId);
    const lines = active(o);
    const seats = [...new Set(lines.map((l) => l.seat).filter((s) => s && s > 0))].sort((a, b) => a - b);
    if (!seats.length) throw new BusinessRuleError('Assign seats to the items first.', 'NO_SEATS');
    const keepOnOriginal = lines.some((l) => !l.seat) ? null : seats[0];
    const bills = [];
    for (const seat of seats) {
      if (seat === keepOnOriginal) continue;
      const res = await splitOrderTx(tx, ctx, orderId, lines.filter((l) => l.seat === seat).map((l) => l.id));
      await tx.order.update({ where: { id: res.split.id, businessId: ctx.businessId }, data: { holdLabel: null, meta: { seat } } });
      bills.push({ seat, orderId: res.split.id, number: res.split.number, totalCents: res.split.totalCents });
    }
    await writeAudit(tx, ctx, 'order.split.seats', { entity: 'order', entityId: orderId, meta: { seats } });
    const original = await tx.order.findFirst({ where: { id: orderId, businessId: ctx.businessId }, select: { id: true, number: true, totalCents: true } });
    return { data: { original: { ...original, seat: keepOnOriginal }, bills } };
  }),

  /** Equal split amounts for "split N ways" (each guest then pays their share as a separate tender). */
  splitEqual: async (ctx, orderId, { ways }) => {
    const o = await loadOrder(ctx, orderId);
    const due = Number(o.totalCents) - Number(o.paidCents);
    if (due <= 0) throw new BusinessRuleError('Nothing is left to pay.', 'NOTHING_DUE');
    return { data: { dueCents: due, ways, shares: equalShares(due, ways).map((amountCents, i) => ({ label: `${i + 1}/${ways}`, amountCents })) } };
  },

  /** Pre-bill / guest check: printable document; optionally flags the table "bill requested". */
  prebill: (ctx, orderId, { markTable }) => withTenant(ctx, async (tx) => {
    const { data: o } = await ordersService.get(ctx, orderId);
    if (!['OPEN', 'HELD', 'PARTIALLY_PAID'].includes(o.status)) throw new BusinessRuleError('This bill is already closed.', 'ORDER_LOCKED');
    const table = o.tableId ? await tx.foodTable.findFirst({ where: { id: o.tableId, businessId: ctx.businessId } }) : null;
    const cur = o.currency;
    const lines = [
      { text: ctx.businessName || 'Guest check', align: 'center', bold: true }, { text: 'GUEST CHECK — NOT A RECEIPT', align: 'center' },
      { text: `${o.number}${table ? `  Table ${table.name}` : ''}${o.guests ? `  Guests ${o.guests}` : ''}` }, { text: new Date().toLocaleString('en-US', { timeZone: ctx.timezone || 'UTC' }) }, { divider: true },
      ...active(o).flatMap((l) => [{ left: `${Number(l.quantity)} x ${l.name}${l.seat ? ` (S${l.seat})` : ''}`, right: l.compReason ? 'COMP' : money(l.lineSubtotalCents, cur) }, ...(Array.isArray(l.modifiers) ? l.modifiers.map((m) => ({ text: `   + ${m.name}` })) : [])]),
      { divider: true },
      { left: 'Subtotal', right: money(o.subtotalCents, cur) },
      ...(Number(o.lineDiscountCents) + Number(o.billDiscountCents) > 0 ? [{ left: 'Discounts', right: `-${money(Number(o.lineDiscountCents) + Number(o.billDiscountCents), cur)}` }] : []),
      ...(Number(o.serviceChargeCents) > 0 ? [{ left: `Service charge (${Number(o.serviceChargeRate)}%)`, right: money(o.serviceChargeCents, cur) }] : []),
      { left: 'Tax', right: money(o.taxCents, cur) }, { left: 'TOTAL', right: money(o.totalCents, cur), bold: true, size: 2 },
      ...(Number(o.paidCents) > 0 ? [{ left: 'Paid', right: money(o.paidCents, cur) }, { left: 'Balance due', right: money(Number(o.totalCents) - Number(o.paidCents), cur), bold: true }] : []),
      { divider: true }, { text: 'Suggested tip: 15% ' + money(Math.round(Number(o.totalCents) * 0.15), cur) + ' · 18% ' + money(Math.round(Number(o.totalCents) * 0.18), cur) + ' · 20% ' + money(Math.round(Number(o.totalCents) * 0.2), cur), align: 'center' },
      { cut: true },
    ];
    if (markTable && table?.currentOrderId === o.id && table.status !== 'BILL_REQUESTED') {
      await tx.foodTable.update({ where: { id: table.id }, data: { status: 'BILL_REQUESTED', version: { increment: 1 } } });
      await emitEvent(tx, ctx, 'table.updated', { tableId: table.id, status: 'BILL_REQUESTED' });
    }
    await writeAudit(tx, ctx, 'order.prebill.printed', { entity: 'order', entityId: o.id, meta: { totalCents: Number(o.totalCents) } });
    return { data: { printerKey: 'receipt', document: { type: 'prebill', lines }, order: o } };
  }),
};
