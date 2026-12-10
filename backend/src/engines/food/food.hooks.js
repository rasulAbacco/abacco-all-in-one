import { registerOrderHook } from '../../core/orders/orders.hooks.js';
import { registerDashboardWidget } from '../../core/dashboard/dashboard.service.js';
import { registerSnapshotSection } from '../../sync/sync.service.js';
import { assertTableAvailable, occupyTable, releaseTable } from './tables/tables.service.js';
import { assertLineStations, cancelTicketItem, createTicketsForLines, splitTicketsForLines } from './kitchen/kitchen.service.js';
import { saleComponents } from './recipes/recipes.service.js';
import { applyHappyHour, enforceAgeCheck, enforceTabLimit } from './bar/bar.service.js';
import { enforceMenuAvailability, restoreLimits } from './menu/menu.service.js';
import { fireSelfOrderOnPay } from './kiosk/kiosk.service.js';
import { applyStampReward, earnStamps, reverseStamps } from './counter/counter.service.js';
import { assignCallNumber } from './pickup/pickup.service.js';

/** Food engine extensions of the core sale lifecycle (core never imports this file). */
export function registerFoodHooks() {
  registerOrderHook('beforeCreate', 'food', (tx, ctx, input) => assertTableAvailable(tx, ctx, input));
  // Pickup screen: a daily order number + name on every counter / takeaway / kiosk order (platform config pickupScreen).
  // Counter service (Coffee shop): stamp card earn / reward / reversal.
  registerOrderHook('beforeCreate', 'food', (tx, ctx, input) => assignCallNumber(tx, ctx, input));
  registerOrderHook('afterLinesAdded', 'food', (tx, ctx, order, lines) => applyStampReward(tx, ctx, order, lines));
  registerOrderHook('afterPaid', 'food', (tx, ctx, order) => earnStamps(tx, ctx, order));
  registerOrderHook('afterVoid', 'food', (tx, ctx, order) => reverseStamps(tx, ctx, order));
  registerOrderHook('afterCreate', 'food', (tx, ctx, order) => occupyTable(tx, ctx, order));
  // Pub & bar: happy-hour price locked on each line when ordered; tab limit (manager approval past it).
  registerOrderHook('priceLines', 'food', (tx, ctx, order, lines) => applyHappyHour(tx, ctx, order, lines));
  registerOrderHook('afterLinesAdded', 'food', (tx, ctx, order, lines) => enforceTabLimit(tx, ctx, order, lines));
  registerOrderHook('afterLinesAdded', 'food', (tx, ctx, order, lines) => enforceAgeCheck(tx, ctx, order, lines));
  registerOrderHook('afterLinesAdded', 'food', (tx, ctx, order, lines) => enforceMenuAvailability(tx, ctx, order, lines));
  registerOrderHook('afterLinesAdded', 'food', (tx, ctx, order, lines) => assertLineStations(tx, ctx, order, lines));
  registerOrderHook('afterSend', 'food', (tx, ctx, order, lines) => (ctx.modules?.includes('kds') ? createTicketsForLines(tx, ctx, order, lines) : null));
  registerOrderHook('afterLineVoid', 'food', (tx, ctx, order, line) => (line.sentAt ? cancelTicketItem(tx, ctx, order, line) : null));
  registerOrderHook('afterLineVoid', 'food', (tx, ctx, _order, line) => restoreLimits(tx, ctx, [line]));
  // Recipes: a made-to-order item comes off stock as its ingredients (by weight / volume, per size); an item kept in
  // stock (cold-pressed bottle) as itself. Also used for combo choices and bundle contents.
  registerOrderHook('stockLines', 'food', (tx, ctx, line) => (ctx.modules?.includes('recipes') ? saleComponents(tx, ctx, line) : null));
  registerOrderHook('afterPaid', 'food', (tx, ctx, order) => releaseTable(tx, ctx, order));
  // Pay-at-counter kiosk orders go to the kitchen when the cashier takes the payment (kiosk setting "after payment").
  registerOrderHook('afterPaid', 'food', (tx, ctx, order) => (ctx.modules?.includes('kds') ? fireSelfOrderOnPay(tx, ctx, order) : null));
  registerOrderHook('afterVoid', 'food', (tx, ctx, order) => releaseTable(tx, ctx, order));
  // Voiding the whole bill cancels what the kitchen already has (same as voiding each sent line).
  registerOrderHook('afterVoid', 'food', async (tx, ctx, order) => {
    if (!ctx.modules?.includes('kds')) return;
    for (const line of (order.lines || []).filter((l) => l.status === 'ACTIVE' && l.sentAt)) await cancelTicketItem(tx, ctx, order, line);
  });
  registerOrderHook('afterVoid', 'food', (tx, ctx, order) => restoreLimits(tx, ctx, (order.lines || []).filter((l) => l.status === 'ACTIVE')));
  registerOrderHook('afterSplit', 'food', (tx, ctx, source, child, lineIds) => (ctx.modules?.includes('kds') ? splitTicketsForLines(tx, ctx, source, child, lineIds) : null));
  registerOrderHook('afterMerge', 'food', async (tx, ctx, _target, sources) => { for (const s of sources) await releaseTable(tx, ctx, s); });

  registerSnapshotSection('food', 'tables', (tx, ctx) => (ctx.modules.includes('tables') ? tx.foodTable.findMany({ where: { businessId: ctx.businessId, isActive: true }, select: { id: true, name: true, areaId: true, capacity: true, status: true, currentOrderId: true } }) : []));
  registerDashboardWidget('food', 'tables', async (tx, ctx) => {
    if (!ctx.modules.includes('tables')) return null;
    const rows = await tx.foodTable.groupBy({ by: ['status'], where: { businessId: ctx.businessId, isActive: true }, _count: true });
    return Object.fromEntries(rows.map((r) => [r.status, r._count]));
  });
  registerDashboardWidget('food', 'kitchen', async (tx, ctx) => {
    if (!ctx.modules.includes('kds')) return null;
    const rows = await tx.foodKdsTicket.groupBy({ by: ['status'], where: { businessId: ctx.businessId, status: { in: ['NEW', 'ACCEPTED', 'IN_PROGRESS', 'READY'] } }, _count: true });
    return Object.fromEntries(rows.map((r) => [r.status, r._count]));
  });
  registerDashboardWidget('food', 'waitlist', async (tx, ctx) => {
    if (!ctx.modules.includes('reservations')) return null;
    return tx.foodWaitlistEntry.count({ where: { businessId: ctx.businessId, status: { in: ['WAITING', 'NOTIFIED'] } } });
  });
  registerDashboardWidget('food', 'reservationsToday', async (tx, ctx) => {
    if (!ctx.modules.includes('reservations')) return null;
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return tx.foodReservation.count({ where: { businessId: ctx.businessId, reservedFor: { gte: start, lt: new Date(start.getTime() + 86400000) }, status: { in: ['BOOKED', 'CONFIRMED'] } } });
  });
}
