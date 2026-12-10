import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ForbiddenError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { dayRange, todayIn } from '../../../shared/utils/dates.js';
import { BUSINESS_TYPES } from '../../../shared/config/businessTypes.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { getFoodSettings } from '../settings/settings.service.js';
import { kitchenTimesForOrders, moveOrderTickets } from '../kitchen/kitchen.service.js';
import { displayName, hasPickupScreen, pickupStage, showsOnPickup } from './pickup.rules.js';
import { pickupRepository as repo } from './pickup.repository.js';

const typeConfig = (ctx) => BUSINESS_TYPES[ctx.businessType] || null;

/** Route guard: the pickup screen exists only for platforms whose config has pickupScreen (or the counter pickup board). */
export function requirePickup() {
  return (req, _res, next) => (hasPickupScreen(typeConfig(req.ctx))
    ? next() : next(new ForbiddenError('The pickup screen is not part of this business type.', 'FEATURE_OFF')));
}

/**
 * Order hook (beforeCreate): an order that shows on the pickup screen (counter, takeaway or kiosk order with no table,
 * per the platform config) gets the next order number of the business's day — 1, 2, 3 … from midnight in the
 * business time zone — and the name to call. Stored on the order (meta.callout), printed on the receipt and the
 * kitchen ticket, and shown on the pickup screen. The POS passes the name as meta.callName.
 */
export async function assignCallNumber(tx, ctx, input) {
  if (!showsOnPickup(typeConfig(ctx), { ...input, orderType: input.orderType || 'COUNTER' })) return;
  const meta = { ...(input.meta || {}) };
  if (meta.callout?.number) return;
  const day = todayIn(ctx.timezone || 'UTC');
  const seq = await nextNumber(tx, ctx.businessId, `call:${day}`, 'C', 1);
  const number = Number(seq.split('-').pop());
  const name = String(meta.callName || input.customerName || '').trim().slice(0, 30) || null;
  delete meta.callName;
  input.meta = { ...meta, callout: { number, name } };
}

async function numberedOrder(tx, ctx, orderId) {
  const o = await repo.order(tx, ctx, orderId);
  if (!o) throw new NotFoundError('Order');
  if (!o.meta?.callout?.number) throw new BusinessRuleError('This order has no pickup number.', 'NOT_ON_PICKUP');
  return o;
}
const payloadOf = (o) => ({ orderId: o.id, orderNumber: o.number, callNumber: o.meta.callout.number, name: displayName(o.meta.callout.name) });

export const pickupService = {
  /**
   * Today's numbered orders by stage: preparing (in the kitchen), ready (every ticket bumped, or marked ready at the
   * counter: call it out) and recently collected, plus the screen settings (chime, voice, names, how long ready
   * numbers stay). Names are first names only.
   */
  board: (ctx) => withTenant(ctx, async (tx) => {
    const settings = (await getFoodSettings(tx, ctx)).pickup;
    const { start } = dayRange(undefined, undefined, ctx.timezone || 'UTC');
    const orders = (await repo.recentOrders(tx, ctx, start)).filter((o) => o.meta?.callout?.number);
    const times = await kitchenTimesForOrders(tx, ctx, orders.map((o) => o.id));
    const kdsOn = !!ctx.modules?.includes('kds');
    const out = { preparing: [], ready: [], collected: [] };
    for (const o of orders) {
      const k = times.get(o.id) || null;
      const manual = o.meta.pickup || {};
      const stage = pickupStage({ kitchen: k, manual, kdsOn });
      if (!stage) continue; // nothing went to the kitchen yet (unpaid kiosk order, or only bottled drinks)
      out[stage].push({
        orderId: o.id, orderNumber: o.number, callNumber: o.meta.callout.number, name: settings.showNames ? displayName(o.meta.callout.name) : null,
        status: o.status, orderType: o.orderType, channel: o.channel, stage: k?.stage || (stage === 'ready' ? 'ready' : stage === 'collected' ? 'served' : 'sent'),
        sentAt: k?.firstAt || o.createdAt, readyAt: k?.readyAt || manual.readyAt || null, servedAt: k?.servedAt || manual.collectedAt || null,
        calledAt: manual.calledAt || null, calls: manual.calls || 0,
        items: o.lines.map((l) => ({ name: l.name, quantity: Number(l.quantity), modifiers: (l.modifiers || []).map((m) => m.name) })),
      });
    }
    out.ready.sort((a, b) => new Date(a.readyAt) - new Date(b.readyAt));
    out.collected = out.collected.sort((a, b) => new Date(b.servedAt) - new Date(a.servedAt)).slice(0, settings.collectedShown || 8);
    return { data: { ...out, settings, kds: kdsOn } };
  }),

  /** Ready at the counter: every ticket still in the kitchen is bumped to READY (no KDS: the order is marked ready). */
  markReady: (ctx, orderId) => withTenant(ctx, async (tx) => {
    const o = await numberedOrder(tx, ctx, orderId);
    const tickets = await repo.liveTickets(tx, ctx, orderId);
    if (tickets.length) {
      if (tickets.every((t) => ['READY', 'SERVED'].includes(t.status))) throw new BusinessRuleError('This order is already ready.', 'ALREADY_READY');
      await moveOrderTickets(tx, ctx, orderId, ['NEW', 'ACCEPTED', 'IN_PROGRESS'], 'READY'); // emits pickup.ready
      await repo.setPickup(tx, ctx, o, { readyAt: new Date().toISOString() });
    } else {
      if (o.meta.pickup?.readyAt) throw new BusinessRuleError('This order is already ready.', 'ALREADY_READY');
      await repo.setPickup(tx, ctx, o, { readyAt: new Date().toISOString(), collectedAt: null });
      await emitEvent(tx, ctx, 'pickup.ready', payloadOf(o));
    }
    await writeAudit(tx, ctx, 'pickup.order.ready', { entity: 'order', entityId: o.id, meta: { callNumber: o.meta.callout.number } });
    return { data: payloadOf(o) };
  }),

  /** "Call again": the screens chime and speak the number once more (and the number jumps to the front). */
  callAgain: (ctx, orderId) => withTenant(ctx, async (tx) => {
    const o = await numberedOrder(tx, ctx, orderId);
    const tickets = await repo.liveTickets(tx, ctx, orderId);
    const ready = tickets.length ? tickets.every((t) => t.status === 'READY') : !!o.meta.pickup?.readyAt && !o.meta.pickup?.collectedAt;
    if (!ready) throw new BusinessRuleError('Only a ready order can be called.', 'NOT_READY');
    const calls = (o.meta.pickup?.calls || 0) + 1;
    const calledAt = new Date().toISOString();
    await repo.setPickup(tx, ctx, o, { calls, calledAt });
    await emitEvent(tx, ctx, 'pickup.called', { ...payloadOf(o), calls });
    return { data: { ...payloadOf(o), calls, calledAt } };
  }),

  /** Handed over: every ready ticket is marked served (same as Expo "served") and the number leaves the screen. */
  collected: (ctx, orderId) => withTenant(ctx, async (tx) => {
    const o = await numberedOrder(tx, ctx, orderId);
    const tickets = await repo.liveTickets(tx, ctx, orderId);
    if (tickets.length) {
      if (!tickets.some((t) => t.status === 'READY')) throw new BusinessRuleError('Nothing is ready to hand over for this order.', 'NOTHING_READY');
      await moveOrderTickets(tx, ctx, orderId, ['READY'], 'SERVED'); // emits pickup.collected once all are served
    } else {
      if (!o.meta.pickup?.readyAt) throw new BusinessRuleError('Mark the order ready first.', 'NOTHING_READY');
      await emitEvent(tx, ctx, 'pickup.collected', payloadOf(o));
    }
    await repo.setPickup(tx, ctx, o, { collectedAt: new Date().toISOString() });
    return { data: payloadOf(o) };
  }),

  /** Back to preparing (marked ready by mistake, or something is missing): ready tickets go back to the kitchen. */
  recall: (ctx, orderId) => withTenant(ctx, async (tx) => {
    const o = await numberedOrder(tx, ctx, orderId);
    const tickets = await repo.liveTickets(tx, ctx, orderId);
    if (tickets.length) {
      if (!tickets.some((t) => t.status === 'READY')) throw new BusinessRuleError('This order is not on the ready list.', 'NOT_READY');
      await moveOrderTickets(tx, ctx, orderId, ['READY'], 'IN_PROGRESS');
    } else if (!o.meta.pickup?.readyAt || o.meta.pickup?.collectedAt) throw new BusinessRuleError('This order is not on the ready list.', 'NOT_READY');
    await repo.setPickup(tx, ctx, o, { readyAt: null, calledAt: null, calls: null, collectedAt: null });
    await emitEvent(tx, ctx, 'pickup.recalled', payloadOf(o));
    return { data: payloadOf(o) };
  }),
};
