import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { recipeCards } from '../recipes/recipes.service.js';
import { announcePickup } from '../pickup/pickup.events.js';
import { kitchenRepository as repo } from './kitchen.repository.js';

/** Ticket lifecycle (KOT/KDS). RECALLED moves a bumped ticket back onto the screen. */
const FLOW = { NEW: ['ACCEPTED', 'IN_PROGRESS', 'READY', 'CANCELLED'], ACCEPTED: ['IN_PROGRESS', 'READY', 'CANCELLED'], IN_PROGRESS: ['READY', 'CANCELLED'], READY: ['SERVED', 'IN_PROGRESS'], SERVED: ['IN_PROGRESS'], CANCELLED: [] };
const STAMP = { ACCEPTED: 'acceptedAt', IN_PROGRESS: 'startedAt', READY: 'readyAt', SERVED: 'servedAt', CANCELLED: 'cancelledAt' };
const LINE_STATUS = { ACCEPTED: 'accepted', IN_PROGRESS: 'preparing', READY: 'ready', SERVED: 'served', CANCELLED: 'cancelled' };
export const ACTIVE_TICKET = ['NEW', 'ACCEPTED', 'IN_PROGRESS', 'READY'];

/** Kitchen progress of a whole order, as the POS shows it: the least advanced live ticket sets the stage. */
const STAGES = ['NEW', 'ACCEPTED', 'IN_PROGRESS', 'READY', 'SERVED'];
const STAGE_KEY = { NEW: 'sent', ACCEPTED: 'accepted', IN_PROGRESS: 'preparing', READY: 'ready', SERVED: 'served' };

/** Map<orderId, 'sent'|'accepted'|'preparing'|'ready'|'served'>; orders with no live ticket are left out. */
export async function kitchenStatusForOrders(tx, ctx, orderIds) {
  if (!orderIds.length) return new Map();
  const tickets = await tx.foodKdsTicket.findMany({ where: { businessId: ctx.businessId, orderId: { in: orderIds }, status: { in: STAGES } }, select: { orderId: true, status: true } });
  const least = new Map();
  for (const t of tickets) {
    const i = STAGES.indexOf(t.status);
    if (!least.has(t.orderId) || i < least.get(t.orderId)) least.set(t.orderId, i);
  }
  return new Map([...least].map(([id, i]) => [id, STAGE_KEY[STAGES[i]]]));
}

/**
 * Station routing: the product's own station wins, then the category routing rule, then the first active
 * non-expo station. Expo stations never receive tickets (they watch every station).
 */
export function routeLine(line, product, { stations, routes }) {
  const live = stations.filter((s) => s.kind !== 'expo');
  const has = (id) => id && live.some((s) => s.id === id);
  if (has(line.stationId)) return line.stationId;
  if (has(product?.stationId)) return product.stationId;
  const byCat = routes.get(line.categoryId ?? product?.categoryId);
  if (has(byCat)) return byCat;
  return live[0]?.id ?? null;
}

/** Order hook: creates one kitchen ticket per station for the lines just sent (a "round"). */
/** Kitchen ticket header for self-order orders, e.g. "KIOSK · Sam · Tent 12" or "TABLE QR". */
function selfOrderNote(order) {
  const so = order.meta?.selfOrder;
  if (!so || !['kiosk', 'qr'].includes(order.channel)) return [];
  // With a pickup number the name is already on the "CALL n · Name" line.
  return [[so.source === 'qr' ? 'TABLE QR' : 'KIOSK', order.meta?.callout?.number ? null : order.customerName, so.tent ? `Tent ${so.tent}` : null].filter(Boolean).join(' · ')];
}

/** Pickup number and name on the ticket, e.g. "CALL 27 · Sam" (the KDS shows "#27 Sam"; the pickup screen calls it out). */
export function calloutNote(order) {
  const c = order.meta?.callout;
  return c?.number ? [[`CALL ${c.number}`, c.name].filter(Boolean).join(' · ')] : [];
}

/**
 * Kitchen progress per order with times, for counter pickup boards and speed of service:
 * Map<orderId, { stage, firstAt, readyAt, servedAt }> (stage as in kitchenStatusForOrders; readyAt once every live ticket is ready).
 */
export async function kitchenTimesForOrders(tx, ctx, orderIds) {
  if (!orderIds.length) return new Map();
  const tickets = await tx.foodKdsTicket.findMany({ where: { businessId: ctx.businessId, orderId: { in: orderIds }, status: { in: STAGES } }, select: { orderId: true, status: true, createdAt: true, readyAt: true, servedAt: true } });
  const by = new Map();
  for (const t of tickets) {
    const row = by.get(t.orderId) || { least: Infinity, firstAt: t.createdAt, readyAt: null, servedAt: null, allReady: true, allServed: true };
    row.least = Math.min(row.least, STAGES.indexOf(t.status));
    if (t.createdAt < row.firstAt) row.firstAt = t.createdAt;
    if (!t.readyAt) row.allReady = false; else if (!row.readyAt || t.readyAt > row.readyAt) row.readyAt = t.readyAt;
    if (!t.servedAt) row.allServed = false; else if (!row.servedAt || t.servedAt > row.servedAt) row.servedAt = t.servedAt;
    by.set(t.orderId, row);
  }
  return new Map([...by].map(([id, r]) => [id, { stage: STAGE_KEY[STAGES[r.least]], firstAt: r.firstAt, readyAt: r.allReady ? r.readyAt : null, servedAt: r.allServed ? r.servedAt : null }]));
}

/** Public helper: the kind of station each line is made at ('barista', 'kitchen', 'bar', …), using the same routing as tickets. */
export async function stationKindsForLines(tx, ctx, lines) {
  const productIds = [...new Set(lines.map((l) => l.productId).filter(Boolean))];
  const products = new Map((await repo.productsForTickets(tx, ctx, productIds)).map((p) => [p.id, p]));
  const stations = await repo.stations(tx, ctx, { activeOnly: true });
  const routes = new Map((await repo.routes(tx, ctx)).map((r) => [r.categoryId, r.stationId]));
  const kinds = new Map(stations.map((st) => [st.id, st.kind]));
  return new Map(lines.map((l) => [l.id, { kind: kinds.get(routeLine(l, products.get(l.productId), { stations, routes })) || null, productKind: products.get(l.productId)?.kind || null }]));
}

export async function createTicketsForLines(tx, ctx, order, lines) {
  const productIds = lines.map((l) => l.productId).filter(Boolean);
  const products = new Map((await repo.productsForTickets(tx, ctx, productIds)).map((p) => [p.id, p]));
  // Only prepared items go to the kitchen (menu items, combos, open items) — not bottled/packaged goods.
  const food = lines.filter((l) => l.status === 'ACTIVE' && (!l.productId || ['MENU_ITEM', 'BUNDLE'].includes(products.get(l.productId)?.kind)));
  if (!food.length) return [];
  const stations = await repo.stations(tx, ctx, { activeOnly: true });
  const routes = new Map((await repo.routes(tx, ctx)).map((r) => [r.categoryId, r.stationId]));
  const groups = new Map();
  for (const l of food) {
    const st = routeLine(l, products.get(l.productId), { stations, routes });
    if (!groups.has(st)) groups.set(st, []);
    groups.get(st).push(l);
  }
  const table = order.tableId ? await tx.foodTable.findFirst({ where: { id: order.tableId, businessId: ctx.businessId } }) : null;
  const round = (await tx.foodKdsTicket.count({ where: { businessId: ctx.businessId, orderId: order.id } })) + 1;
  const tickets = [];
  for (const [stationId, items] of groups) {
    const courses = [...new Set(items.map((l) => l.course).filter((c) => c !== null && c !== undefined))];
    const number = await nextNumber(tx, ctx.businessId, 'kot', 'KOT', 5);
    const t = await tx.foodKdsTicket.create({
      data: {
        accountId: ctx.accountId, businessId: ctx.businessId, number, orderId: order.id, orderNumber: order.number, orderType: order.orderType, tableName: table?.name ?? null, stationId, round,
        course: courses.length === 1 ? courses[0] : null, notes: [...calloutNote(order), ...selfOrderNote(order), ...(order.notes ? [order.notes] : [])], createdById: ctx.userId,
        items: { create: items.map((l) => ({ accountId: ctx.accountId, businessId: ctx.businessId, orderLineId: l.id, name: products.get(l.productId)?.kitchenName || l.name, quantity: l.quantity, modifiers: (l.modifiers || []).map((m) => m.name), notes: l.notes, allergens: products.get(l.productId)?.attributes?.allergens || [], seat: l.seat ?? null, course: l.course ?? null })) },
      },
      include: { items: true },
    });
    tickets.push(t);
    await emitEvent(tx, ctx, 'kds.ticket.created', { ticketId: t.id, stationId, orderId: order.id, number, tableName: t.tableName });
  }
  return tickets;
}

/**
 * Order hook: a station chosen on the POS ("send to kitchen") must be one of this business's stations and not
 * the expo screen. Lines without an explicit choice carry the product's station and pass.
 */
export async function assertLineStations(tx, ctx, _order, lines) {
  const ids = [...new Set(lines.map((l) => l.stationId).filter(Boolean))];
  if (!ids.length) return;
  const stations = new Map((await repo.stations(tx, ctx)).map((s) => [s.id, s]));
  for (const id of ids) {
    const st = stations.get(id);
    if (!st) throw new NotFoundError('Kitchen station');
    if (st.kind === 'expo') throw new BusinessRuleError('Items cannot be sent to the expo screen.', 'ROUTE_TO_EXPO');
  }
}

/** A kitchen ticket of this bill and the order lines still live on it (move a whole KOT). */
export async function ticketLinesTx(tx, ctx, orderId, ticketId) {
  const t = await repo.ticket(tx, ctx, ticketId);
  if (!t || t.orderId !== orderId) throw new NotFoundError('Kitchen ticket');
  return { number: t.number, lineIds: t.items.filter((i) => i.status !== 'CANCELLED').map((i) => i.orderLineId) };
}

/**
 * Move items: kitchen tickets follow the moved lines. A ticket whose live items all moved is re-pointed to the
 * new bill and table; a ticket that keeps some items gets a note so the kitchen knows where the rest went.
 */
export async function moveTicketsForLines(tx, ctx, source, target, lineIds, tableName) {
  const tickets = await repo.tickets(tx, { businessId: ctx.businessId, orderId: source.id, items: { some: { orderLineId: { in: lineIds } } } }, { createdAt: 'asc' }, 500);
  const moved = [];
  for (const t of tickets) {
    const live = t.items.filter((i) => i.status !== 'CANCELLED');
    const going = live.filter((i) => lineIds.includes(i.orderLineId));
    if (going.length === live.length) {
      await repo.updateTicket(tx, t.id, { orderId: target.id, orderNumber: target.number, tableName });
      moved.push(t.number);
    } else {
      const note = `Moved to ${tableName ? `table ${tableName}` : target.number}: ${going.map((i) => `${Number(i.quantity)}× ${i.name}`).join(', ')}`;
      await repo.updateTicket(tx, t.id, { notes: [...(t.notes || []), note] });
    }
    await emitEvent(tx, ctx, 'kds.ticket.updated', { ticketId: t.id, orderId: target.id, tableName, number: t.number });
  }
  return moved;
}

/**
 * Order hook (afterSplit): the kitchen tickets follow the dishes to the new bill. A ticket whose live items all
 * moved is re-pointed; a ticket with dishes on both bills is split in two (new KOT number, same station, status
 * and start time, so kitchen timers keep running), and both tickets say where the dishes went.
 */
export async function splitTicketsForLines(tx, ctx, source, target, lineIds) {
  const tickets = await repo.tickets(tx, { businessId: ctx.businessId, orderId: source.id, items: { some: { orderLineId: { in: lineIds } } } }, { createdAt: 'asc' }, 500);
  for (const t of tickets) {
    const live = t.items.filter((i) => i.status !== 'CANCELLED');
    const going = t.items.filter((i) => lineIds.includes(i.orderLineId));
    if (going.filter((i) => i.status !== 'CANCELLED').length === live.length) {
      await repo.updateTicket(tx, t.id, { orderId: target.id, orderNumber: target.number });
      await emitEvent(tx, ctx, 'kds.ticket.updated', { ticketId: t.id, orderId: target.id, tableName: t.tableName, number: t.number });
      continue;
    }
    const number = await nextNumber(tx, ctx.businessId, 'kot', 'KOT', 5);
    const what = going.map((i) => `${Number(i.quantity)}× ${i.name}`).join(', ');
    const copy = await tx.foodKdsTicket.create({
      data: {
        accountId: ctx.accountId, businessId: ctx.businessId, number, orderId: target.id, orderNumber: target.number, orderType: t.orderType, tableName: t.tableName,
        stationId: t.stationId, status: t.status, priority: t.priority, round: t.round, course: t.course, notes: [...(t.notes || []), `Split from ${t.number} (${source.number})`],
        createdById: ctx.userId, acceptedAt: t.acceptedAt, startedAt: t.startedAt, readyAt: t.readyAt, servedAt: t.servedAt, printedAt: t.printedAt, createdAt: t.createdAt,
      },
    });
    await tx.foodKdsTicketItem.updateMany({ where: { id: { in: going.map((i) => i.id) } }, data: { ticketId: copy.id } });
    await repo.updateTicket(tx, t.id, { notes: [...(t.notes || []), `Split to ${number} (${target.number}): ${what}`] });
    await emitEvent(tx, ctx, 'kds.ticket.created', { ticketId: copy.id, stationId: copy.stationId, orderId: target.id, number, tableName: copy.tableName });
    await emitEvent(tx, ctx, 'kds.ticket.updated', { ticketId: t.id, orderId: source.id, tableName: t.tableName, number: t.number });
  }
}

/** Order hook: a voided line is cancelled on the kitchen screen. */
export async function cancelTicketItem(tx, ctx, order, line) {
  const items = await tx.foodKdsTicketItem.findMany({ where: { businessId: ctx.businessId, orderLineId: line.id } });
  for (const it of items) {
    await tx.foodKdsTicketItem.update({ where: { id: it.id }, data: { status: 'CANCELLED' } });
    const rest = await tx.foodKdsTicketItem.count({ where: { ticketId: it.ticketId, status: { not: 'CANCELLED' } } });
    if (!rest) await tx.foodKdsTicket.update({ where: { id: it.ticketId }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
    await emitEvent(tx, ctx, 'kds.ticket.updated', { ticketId: it.ticketId, itemId: it.id, status: 'CANCELLED' });
  }
}

const elapsed = (t) => Math.round((Date.now() - new Date(t.createdAt).getTime()) / 1000);

function decorate(t, stations) {
  const st = stations.get(t.stationId);
  const target = (st?.targetMinutes ?? 15) * 60;
  const e = elapsed(t);
  return { ...t, stationName: st?.name ?? null, elapsedSeconds: e, late: ACTIVE_TICKET.includes(t.status) && e > target, targetSeconds: target };
}

async function moveTicket(tx, ctx, t, status) {
  if (!FLOW[t.status]?.includes(status)) throw new BusinessRuleError(`A ${t.status.toLowerCase()} ticket cannot move to ${status.toLowerCase()}.`, 'BAD_TICKET_TRANSITION', { from: t.status, to: status });
  const recall = ['READY', 'SERVED'].includes(t.status) && status === 'IN_PROGRESS';
  const out = await repo.updateTicket(tx, t.id, { status, ...(STAMP[status] && !recall ? { [STAMP[status]]: new Date() } : {}), ...(recall ? { readyAt: null, servedAt: null } : {}) });
  const live = t.items.filter((i) => i.status !== 'CANCELLED');
  await tx.foodKdsTicketItem.updateMany({ where: { ticketId: t.id, status: { not: 'CANCELLED' } }, data: { status } });
  await tx.orderLine.updateMany({ where: { businessId: ctx.businessId, id: { in: live.map((i) => i.orderLineId) } }, data: { kitchenStatus: LINE_STATUS[status] || 'sent' } });
  if (recall) await writeAudit(tx, ctx, 'kds.ticket.recalled', { entity: 'kds_ticket', entityId: t.id, meta: { number: t.number } });
  await emitEvent(tx, ctx, 'kds.ticket.updated', { ticketId: t.id, status, orderId: t.orderId, tableName: t.tableName, number: t.number });
  if (['READY', 'SERVED'].includes(status)) await announcePickup(tx, ctx, t.orderId);
  return out;
}

/**
 * Moves every ticket of an order that is in one of `from` to `to` (inside the caller's transaction), with the same
 * rules, stamps and events as a KDS bump. Used by the pickup counter (mark ready, hand over, back to preparing).
 */
export async function moveOrderTickets(tx, ctx, orderId, from, to) {
  const tickets = await repo.tickets(tx, { businessId: ctx.businessId, orderId, status: { in: from } }, { createdAt: 'asc' });
  const out = [];
  for (const t of tickets) out.push(await moveTicket(tx, ctx, t, to));
  return out;
}

export const kitchenService = {
  stations: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.stations(tx, ctx) })),
  createStation: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await repo.createStation(tx, ctx, input) })),
  updateStation: (ctx, id, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.station(tx, ctx, id))) throw new NotFoundError('Station');
    return { data: await repo.updateStation(tx, ctx, id, input) };
  }),

  /** Category → station routing rules (the "station routing rules" screen). */
  routes: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.routes(tx, ctx) })),
  saveRoutes: (ctx, { routes }) => withTenant(ctx, async (tx) => {
    const cats = [...new Set(routes.map((r) => r.categoryId))];
    if (cats.length !== routes.length) throw new BusinessRuleError('Each category can be routed to one station only.', 'DUPLICATE_ROUTE');
    if ((await repo.categories(tx, ctx, cats)) !== cats.length) throw new NotFoundError('Category');
    const stations = new Map((await repo.stations(tx, ctx)).map((s) => [s.id, s]));
    for (const r of routes) {
      const st = stations.get(r.stationId);
      if (!st) throw new NotFoundError('Station');
      if (st.kind === 'expo') throw new BusinessRuleError('Items cannot be routed to the expo screen.', 'ROUTE_TO_EXPO');
    }
    await repo.replaceRoutes(tx, ctx, routes);
    await writeAudit(tx, ctx, 'kds.routes.saved', { entity: 'kds_routes', entityId: ctx.businessId, meta: { routes: routes.length } });
    return { data: await repo.routes(tx, ctx) };
  }),

  /** KDS board: active tickets (rush first, then oldest) with elapsed seconds and late flags. */
  board: (ctx, { stationId, view }) => withTenant(ctx, async (tx) => {
    const where = { businessId: ctx.businessId, ...(stationId ? { stationId } : {}), ...(view === 'history' ? { status: { in: ['SERVED', 'CANCELLED'] }, updatedAt: { gte: new Date(Date.now() - 12 * 3600000) } } : { status: { in: ACTIVE_TICKET } }) };
    const tickets = await repo.tickets(tx, where, view === 'history' ? { updatedAt: 'desc' } : [{ priority: 'desc' }, { createdAt: 'asc' }]);
    const stations = new Map((await repo.stations(tx, ctx)).map((s) => [s.id, s]));
    return { data: tickets.map((t) => decorate(t, stations)) };
  }),

  /**
   * KOT lookup (POS): by number (top-bar search, newest first, up to 10) or every KOT of one bill (move items
   * dialog, oldest first). Any status, with the bill, table and station it belongs to.
   */
  findTickets: (ctx, { q, orderId }) => withTenant(ctx, async (tx) => {
    const where = { businessId: ctx.businessId, ...(q ? { number: { contains: q, mode: 'insensitive' } } : {}), ...(orderId ? { orderId } : {}) };
    const tickets = await repo.tickets(tx, where, { createdAt: orderId && !q ? 'asc' : 'desc' }, orderId && !q ? 100 : 10);
    const stations = new Map((await repo.stations(tx, ctx)).map((s) => [s.id, s]));
    return { data: tickets.map((t) => decorate(t, stations)) };
  }),

  /** All-day counts: how many of each item are still to cook (not ready yet), per station or overall. */
  allDay: (ctx, { stationId }) => withTenant(ctx, async (tx) => {
    const tickets = await repo.tickets(tx, { businessId: ctx.businessId, status: { in: ['NEW', 'ACCEPTED', 'IN_PROGRESS'] }, ...(stationId ? { stationId } : {}) }, { createdAt: 'asc' }, 500);
    const counts = new Map();
    for (const t of tickets) for (const i of t.items) {
      if (['CANCELLED', 'READY'].includes(i.status)) continue;
      const key = [i.name, ...i.modifiers].join(' + ');
      const row = counts.get(key) || { name: i.name, modifiers: i.modifiers, quantity: 0, tickets: 0 };
      row.quantity += Number(i.quantity); row.tickets += 1;
      counts.set(key, row);
    }
    return { data: [...counts.values()].sort((a, b) => b.quantity - a.quantity) };
  }),

  /** Expo screen: one card per order with every station's ticket state; "all ready" when nothing is still cooking. */
  expo: (ctx) => withTenant(ctx, async (tx) => {
    const tickets = await repo.tickets(tx, { businessId: ctx.businessId, status: { in: ACTIVE_TICKET } }, [{ priority: 'desc' }, { createdAt: 'asc' }], 400);
    const stations = new Map((await repo.stations(tx, ctx)).map((s) => [s.id, s]));
    const orders = new Map();
    for (const t of tickets.map((x) => decorate(x, stations))) {
      const o = orders.get(t.orderId) || { orderId: t.orderId, orderNumber: t.orderNumber, orderType: t.orderType, tableName: t.tableName, priority: 'NORMAL', firstAt: t.createdAt, tickets: [] };
      o.tickets.push(t);
      if (t.priority === 'RUSH') o.priority = 'RUSH';
      if (t.createdAt < o.firstAt) o.firstAt = t.createdAt;
      orders.set(t.orderId, o);
    }
    return { data: [...orders.values()].map((o) => ({ ...o, allReady: o.tickets.every((t) => t.status === 'READY'), late: o.tickets.some((t) => t.late), elapsedSeconds: Math.round((Date.now() - new Date(o.firstAt).getTime()) / 1000) })) };
  }),

  setStatus: (ctx, id, { status }) => withTenant(ctx, async (tx) => {
    const t = await repo.ticket(tx, ctx, id);
    if (!t) throw new NotFoundError('Ticket');
    return { data: await moveTicket(tx, ctx, t, status) };
  }),

  /** Expo "serve": every READY ticket of the order is marked served in one step. */
  serveOrder: (ctx, orderId) => withTenant(ctx, async (tx) => {
    const tickets = await repo.tickets(tx, { businessId: ctx.businessId, orderId, status: 'READY' }, { createdAt: 'asc' });
    if (!tickets.length) throw new BusinessRuleError('Nothing is ready to serve for this order.', 'NOTHING_READY');
    const out = [];
    for (const t of tickets) out.push(await moveTicket(tx, ctx, t, 'SERVED'));
    return { data: out };
  }),

  setItemStatus: (ctx, id, itemId, { status }) => withTenant(ctx, async (tx) => {
    const it = await tx.foodKdsTicketItem.findFirst({ where: { id: itemId, ticketId: id, businessId: ctx.businessId } });
    if (!it) throw new NotFoundError('Ticket item');
    if (it.status === 'CANCELLED') throw new BusinessRuleError('This item was cancelled.', 'ITEM_CANCELLED');
    await tx.foodKdsTicketItem.update({ where: { id: itemId }, data: { status } });
    await tx.orderLine.updateMany({ where: { businessId: ctx.businessId, id: it.orderLineId }, data: { kitchenStatus: LINE_STATUS[status] || 'sent' } });
    const items = await tx.foodKdsTicketItem.findMany({ where: { ticketId: id, status: { not: 'CANCELLED' } } });
    const allReady = items.every((i) => i.status === 'READY');
    if (allReady) await tx.foodKdsTicket.update({ where: { id }, data: { status: 'READY', readyAt: new Date() } });
    else await tx.foodKdsTicket.updateMany({ where: { id, status: { in: ['NEW', 'ACCEPTED'] } }, data: { status: 'IN_PROGRESS', startedAt: new Date() } });
    await emitEvent(tx, ctx, 'kds.ticket.updated', { ticketId: id, itemId, status });
    if (allReady) await announcePickup(tx, ctx, (await repo.ticket(tx, ctx, id))?.orderId);
    return { data: await repo.ticket(tx, ctx, id) };
  }),
  setPriority: (ctx, id, { priority }) => withTenant(ctx, async (tx) => {
    if (!(await repo.ticket(tx, ctx, id))) throw new NotFoundError('Ticket');
    const out = await repo.updateTicket(tx, id, { priority });
    await emitEvent(tx, ctx, 'kds.ticket.updated', { ticketId: id, priority });
    return { data: out };
  }),
  /**
   * Remake (barista / kitchen): the drink was wrong or spilled. A new ticket for the same station with the chosen
   * items (default: every live item), marked RUSH and "REMAKE of KOT-… · reason", goes to the top of the screen.
   * The bill does not change; the remake is audited and shows in the café report.
   */
  remake: (ctx, id, { itemIds, reason }) => withTenant(ctx, async (tx) => {
    const t = await repo.ticket(tx, ctx, id);
    if (!t) throw new NotFoundError('Ticket');
    if (t.status === 'CANCELLED') throw new BusinessRuleError('A cancelled ticket cannot be remade.', 'TICKET_CANCELLED');
    const items = t.items.filter((i) => i.status !== 'CANCELLED' && (!itemIds?.length || itemIds.includes(i.id)));
    if (!items.length) throw new BusinessRuleError('Choose an item to remake.', 'NOTHING_TO_REMAKE');
    const number = await nextNumber(tx, ctx.businessId, 'kot', 'KOT', 5);
    const round = (await tx.foodKdsTicket.count({ where: { businessId: ctx.businessId, orderId: t.orderId } })) + 1;
    const copy = await tx.foodKdsTicket.create({
      data: {
        accountId: ctx.accountId, businessId: ctx.businessId, number, orderId: t.orderId, orderNumber: t.orderNumber, orderType: t.orderType, tableName: t.tableName,
        stationId: t.stationId, priority: 'RUSH', round, course: t.course, createdById: ctx.userId,
        notes: [...(t.notes || []).filter((n) => String(n).startsWith('CALL ')), `REMAKE of ${t.number}${reason ? ` · ${reason}` : ''}`],
        items: { create: items.map((i) => ({ accountId: ctx.accountId, businessId: ctx.businessId, orderLineId: i.orderLineId, name: i.name, quantity: i.quantity, modifiers: i.modifiers, notes: i.notes, allergens: i.allergens, seat: i.seat, course: i.course })) },
      },
      include: { items: true },
    });
    await writeAudit(tx, ctx, 'kds.ticket.remade', { entity: 'kds_ticket', entityId: t.id, meta: { number: t.number, remake: number, reason: reason || null, items: items.map((i) => `${Number(i.quantity)}× ${i.name}`) } });
    await emitEvent(tx, ctx, 'kds.ticket.created', { ticketId: copy.id, stationId: copy.stationId, orderId: t.orderId, number, tableName: t.tableName, remakeOf: t.number });
    const stations = new Map((await repo.stations(tx, ctx)).map((s) => [s.id, s]));
    return { data: decorate(copy, stations) };
  }),

  /** Recipe on screen: how to make each item on the ticket (size-specific recipe first). */
  recipes: (ctx, id) => withTenant(ctx, async (tx) => {
    const t = await repo.ticket(tx, ctx, id);
    if (!t) throw new NotFoundError('Ticket');
    const lines = await tx.orderLine.findMany({ where: { businessId: ctx.businessId, id: { in: t.items.map((i) => i.orderLineId) } }, select: { id: true, productId: true, variantId: true } });
    const byLine = new Map(lines.map((l) => [l.id, l]));
    const cards = await recipeCards(tx, ctx, t.items.map((i) => ({ key: i.id, productId: byLine.get(i.orderLineId)?.productId, variantId: byLine.get(i.orderLineId)?.variantId })));
    return { data: t.items.map((i) => ({ itemId: i.id, name: i.name, modifiers: i.modifiers, recipe: cards.get(i.id) || null })) };
  }),

  /** Printable KOT (the Bridge turns this into ESC/POS). Marks the ticket printed. */
  print: (ctx, id) => withTenant(ctx, async (tx) => {
    const t = await repo.ticket(tx, ctx, id);
    if (!t) throw new NotFoundError('Ticket');
    const station = t.stationId ? await repo.station(tx, ctx, t.stationId) : null;
    await repo.updateTicket(tx, id, { printedAt: new Date() });
    const lines = [
      { text: station?.name?.toUpperCase() || 'KITCHEN', align: 'center', bold: true }, { text: `${t.number}  ${t.orderType}${t.tableName ? `  TABLE ${t.tableName}` : ''}`, bold: true, size: 2 },
      { text: `Bill ${t.orderNumber}  Round ${t.round}${t.course ? `  Course ${t.course}` : ''}${t.priority === 'RUSH' ? '  *** RUSH ***' : ''}` }, { text: new Date().toLocaleString('en-US', { timeZone: ctx.timezone || 'UTC' }) }, { divider: true },
      ...t.items.filter((i) => i.status !== 'CANCELLED').flatMap((i) => [{ text: `${Number(i.quantity)} x ${i.name}${i.seat ? `  (seat ${i.seat})` : ''}`, bold: true, size: 2 }, ...i.modifiers.map((m) => ({ text: `   + ${m}` })), ...(i.notes ? [{ text: `   ! ${i.notes}` }] : []), ...(i.allergens.length ? [{ text: `   ALLERGY: ${i.allergens.join(', ')}`, bold: true }] : [])]),
      ...t.items.filter((i) => i.status === 'CANCELLED').map((i) => ({ text: `VOID ${Number(i.quantity)} x ${i.name}`, bold: true })),
      ...(Array.isArray(t.notes) ? t.notes.map((n) => ({ text: `NOTE: ${n}` })) : []), { cut: true },
    ];
    return { data: { printerKey: station?.printerKey ?? 'kitchen', document: { type: 'kot', lines } } };
  }),
};
