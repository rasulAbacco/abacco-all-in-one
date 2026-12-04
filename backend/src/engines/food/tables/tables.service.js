import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { createOrderTx, ordersService } from '../../../core/orders/orders.service.js';
import { autoGratuityRate, getFoodSettings } from '../settings/settings.service.js';
import { tablesRepository as repo } from './tables.repository.js';

export { TABLE_STATUSES } from './tables.validation.js';

/** An active table of this business inside an existing transaction (used by move items / KOT). */
export async function getTableTx(tx, ctx, id) {
  const t = await repo.table(tx, ctx, id);
  if (!t) throw new NotFoundError('Table');
  return t;
}

/** Order-hook helpers (called inside the order transaction). */
export async function occupyTable(tx, ctx, order) {
  if (!order.tableId) return;
  await repo.lockTable(tx, ctx, order.tableId);
  const t = await repo.table(tx, ctx, order.tableId);
  if (!t) throw new NotFoundError('Table');
  if (t.currentOrderId && t.currentOrderId !== order.id) throw new ConflictError(`${t.name} already has an open bill.`, 'TABLE_OCCUPIED', { orderId: t.currentOrderId });
  await repo.updateTable(tx, ctx, t.id, { status: 'OCCUPIED', currentOrderId: order.id, occupiedAt: new Date(), serverId: order.serverId });
  await emitEvent(tx, ctx, 'table.updated', { tableId: t.id, status: 'OCCUPIED', orderId: order.id });
}

export async function releaseTable(tx, ctx, order) {
  if (!order.tableId) return;
  const t = await repo.table(tx, ctx, order.tableId);
  if (!t || t.currentOrderId !== order.id) return;
  const settings = await getFoodSettings(tx, ctx);
  const next = settings.tableCleaning ? 'CLEANING' : 'FREE';
  await repo.updateTable(tx, ctx, t.id, { status: next, currentOrderId: null, occupiedAt: null, serverId: null });
  await emitEvent(tx, ctx, 'table.updated', { tableId: t.id, status: next });
}

export async function assertTableAvailable(tx, ctx, input) {
  if (!input.tableId) return;
  const t = await repo.table(tx, ctx, input.tableId);
  if (!t) throw new NotFoundError('Table');
  if (t.currentOrderId) throw new ConflictError(`${t.name} already has an open bill.`, 'TABLE_OCCUPIED', { orderId: t.currentOrderId });
}

/**
 * Seats a party on a table inside an existing transaction (used by table open, reservations and the waitlist).
 * Applies auto-gratuity for large parties from the restaurant settings.
 */
export async function seatPartyTx(tx, ctx, tableId, { guests, notes, customerId, customerName, customerPhone, meta = {} }) {
  const settings = await getFoodSettings(tx, ctx);
  const rate = autoGratuityRate(settings, guests);
  const { order } = await createOrderTx(tx, ctx, {
    orderType: 'DINE_IN', channel: 'pos', tableId, guests, notes, customerId, customerName, customerPhone, lines: [], extraChargesCents: 0,
    ...(rate !== undefined ? { serviceChargeRate: rate } : {}), meta: { ...meta, ...(rate !== undefined ? { autoGratuity: rate } : {}) },
  });
  return order;
}

const minutesSince = (d) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / 60000) : null);

export const tablesService = {
  /** Table board: areas → tables with live bill summary, seated minutes, server, next reservation and kitchen state. */
  floor: (ctx) => withTenant(ctx, async (tx) => {
    const areas = await repo.floor(tx, ctx);
    const all = areas.flatMap((a) => a.tables);
    const ids = all.map((t) => t.currentOrderId).filter(Boolean);
    const orders = new Map((await repo.openOrders(tx, ctx, ids)).map((o) => [o.id, o]));
    const ready = new Map((await repo.readyTickets(tx, ctx, ids)).map((r) => [r.orderId, r._count]));
    const unsent = new Map((await repo.unsentLines(tx, ctx, ids)).map((r) => [r.orderId, r._count]));
    const servers = new Map((await repo.servers(tx, ctx, [...new Set(all.map((t) => t.serverId).filter(Boolean))])).map((u) => [u.id, u.name]));
    const now = new Date();
    const upcoming = await repo.upcomingReservations(tx, ctx, new Date(now.getTime() - 15 * 60000), new Date(now.getTime() + 4 * 3600000));
    const nextRes = new Map();
    for (const r of upcoming) if (!nextRes.has(r.tableId)) nextRes.set(r.tableId, r);
    return {
      data: areas.map((a) => ({
        ...a,
        tables: a.tables.map((t) => {
          const o = t.currentOrderId ? orders.get(t.currentOrderId) : null;
          return {
            ...t, seatedMinutes: minutesSince(t.occupiedAt), serverName: servers.get(t.serverId) || null, nextReservation: nextRes.get(t.id) || null,
            order: o ? { id: o.id, number: o.number, status: o.status, channel: o.channel, totalCents: o.totalCents, paidCents: o.paidCents, guests: o.guests, items: o._count.lines, openedAt: o.createdAt, readyTickets: ready.get(o.id) || 0, unsentItems: unsent.get(o.id) || 0 } : null,
          };
        }),
      })),
    };
  }),
  createArea: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await repo.createArea(tx, ctx, input) })),
  updateArea: (ctx, id, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.area(tx, ctx, id))) throw new NotFoundError('Area');
    if (input.isActive === false && (await repo.activeTablesInArea(tx, ctx, id))) throw new BusinessRuleError('Move or remove the tables in this area first.', 'AREA_NOT_EMPTY');
    return { data: await repo.updateArea(tx, ctx, id, input) };
  }),
  createTable: (ctx, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.area(tx, ctx, input.areaId))) throw new NotFoundError('Area');
    return { data: await repo.createTable(tx, ctx, input) };
  }),
  updateTable: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const t = await repo.table(tx, ctx, id);
    if (!t) throw new NotFoundError('Table');
    if (input.isActive === false && t.currentOrderId) throw new BusinessRuleError('Close the open bill before removing this table.', 'TABLE_OCCUPIED');
    if (input.areaId && !(await repo.area(tx, ctx, input.areaId))) throw new NotFoundError('Area');
    return { data: await repo.updateTable(tx, ctx, id, input) };
  }),
  /** Floor plan editor save: positions, sizes, rotation and shape for many tables at once. */
  saveLayout: (ctx, { tables }) => withTenant(ctx, async (tx) => {
    const found = await repo.tables(tx, ctx, tables.map((t) => t.id));
    if (found.length !== new Set(tables.map((t) => t.id)).size) throw new NotFoundError('Table');
    for (const areaId of new Set(tables.map((t) => t.areaId).filter(Boolean))) if (!(await repo.area(tx, ctx, areaId))) throw new NotFoundError('Area');
    for (const { id, ...geo } of tables) await repo.updateTable(tx, ctx, id, geo);
    await writeAudit(tx, ctx, 'floor.layout.saved', { entity: 'floor', entityId: ctx.businessId, meta: { tables: tables.length } });
    await emitEvent(tx, ctx, 'floor.updated', { tables: tables.length });
    return { data: { saved: tables.length } };
  }),
  setStatus: (ctx, id, { status }) => withTenant(ctx, async (tx) => {
    const t = await repo.table(tx, ctx, id);
    if (!t) throw new NotFoundError('Table');
    if (t.currentOrderId && !['OCCUPIED', 'BILL_REQUESTED'].includes(status)) throw new BusinessRuleError('This table has an open bill.', 'TABLE_OCCUPIED');
    if (!t.currentOrderId && ['OCCUPIED', 'BILL_REQUESTED'].includes(status)) throw new BusinessRuleError('Open a bill to seat guests.', 'NO_ORDER');
    const out = await repo.updateTable(tx, ctx, id, { status });
    await emitEvent(tx, ctx, 'table.updated', { tableId: id, status });
    return { data: out };
  }),
  /** Seat guests: opens a dine-in bill on the table (auto-gratuity for large parties). */
  open: (ctx, id, input) => withTenant(ctx, async (tx) => ({ data: await seatPartyTx(tx, ctx, id, input) })),
  /** Hand the table (and its open bill) to another server. */
  assignServer: (ctx, id, { serverId }) => withTenant(ctx, async (tx) => {
    const t = await repo.table(tx, ctx, id);
    if (!t) throw new NotFoundError('Table');
    if (!(await repo.serverHasAccess(tx, ctx, serverId))) throw new NotFoundError('Server');
    await repo.updateTable(tx, ctx, id, { serverId });
    if (t.currentOrderId) await tx.order.update({ where: { id: t.currentOrderId, businessId: ctx.businessId }, data: { serverId, version: { increment: 1 } } });
    await writeAudit(tx, ctx, 'table.server.assigned', { entity: 'table', entityId: id, before: { serverId: t.serverId }, after: { serverId } });
    await emitEvent(tx, ctx, 'table.updated', { tableId: id, serverId });
    return { data: { tableId: id, serverId } };
  }),
  /** Move the open bill to another (free) table. */
  transfer: (ctx, id, { toTableId }) => withTenant(ctx, async (tx) => {
    if (id === toTableId) throw new BusinessRuleError('Choose a different table.', 'SAME_TABLE');
    await repo.lockTable(tx, ctx, id); await repo.lockTable(tx, ctx, toTableId);
    const from = await repo.table(tx, ctx, id); const to = await repo.table(tx, ctx, toTableId);
    if (!from || !to) throw new NotFoundError('Table');
    if (!from.currentOrderId) throw new BusinessRuleError(`${from.name} has no open bill.`, 'NO_ORDER');
    if (to.currentOrderId) throw new ConflictError(`${to.name} is occupied. Use merge instead.`, 'TABLE_OCCUPIED');
    await tx.order.update({ where: { id: from.currentOrderId, businessId: ctx.businessId }, data: { tableId: to.id, version: { increment: 1 } } });
    await repo.updateTable(tx, ctx, to.id, { status: from.status, currentOrderId: from.currentOrderId, occupiedAt: from.occupiedAt, serverId: from.serverId });
    await repo.updateTable(tx, ctx, from.id, { status: 'FREE', currentOrderId: null, occupiedAt: null, serverId: null });
    await tx.foodKdsTicket.updateMany({ where: { businessId: ctx.businessId, orderId: from.currentOrderId }, data: { tableName: to.name } });
    await writeAudit(tx, ctx, 'table.transferred', { entity: 'order', entityId: from.currentOrderId, meta: { from: from.name, to: to.name } });
    await emitEvent(tx, ctx, 'table.updated', { tableId: from.id, status: 'FREE' });
    await emitEvent(tx, ctx, 'table.updated', { tableId: to.id, status: from.status, orderId: from.currentOrderId });
    return { data: { from: from.id, to: to.id, orderId: from.currentOrderId } };
  }),
  /** Join tables: merges the other tables' bills into this table's bill (sources are freed by the afterMerge hook). */
  merge: async (ctx, id, { tableIds }) => {
    if (tableIds.includes(id)) throw new BusinessRuleError('A table cannot be merged into itself.', 'MERGE_SELF');
    const { target, sources } = await withTenant(ctx, async (tx) => {
      const t = await repo.table(tx, ctx, id);
      if (!t?.currentOrderId) throw new BusinessRuleError('This table has no open bill.', 'NO_ORDER');
      const others = [];
      for (const tid of tableIds) {
        const o = await repo.table(tx, ctx, tid);
        if (!o?.currentOrderId) throw new BusinessRuleError(`${o?.name || 'Table'} has no open bill.`, 'NO_ORDER');
        others.push(o.currentOrderId);
      }
      return { target: t.currentOrderId, sources: others };
    });
    return ordersService.merge(ctx, target, { sourceOrderIds: sources });
  },
};
