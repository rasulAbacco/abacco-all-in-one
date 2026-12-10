import { emitEvent } from '../../../shared/events/outbox.js';
import { displayName } from './pickup.rules.js';

/**
 * Called by the kitchen after a ticket moves (KDS bump, expo serve, pickup counter). When the last live ticket of a
 * numbered order turns READY the pickup screens get `pickup.ready` (chime + spoken number); when every ticket is
 * SERVED they get `pickup.collected`. Orders without a call number (table bills) emit nothing.
 */
export async function announcePickup(tx, ctx, orderId) {
  if (!orderId) return;
  const order = await tx.order.findFirst({ where: { id: orderId, businessId: ctx.businessId }, select: { id: true, number: true, meta: true } });
  const call = order?.meta?.callout;
  if (!call?.number) return;
  const tickets = await tx.foodKdsTicket.findMany({ where: { businessId: ctx.businessId, orderId, status: { not: 'CANCELLED' } }, select: { status: true } });
  if (!tickets.length) return;
  const payload = { orderId, orderNumber: order.number, callNumber: call.number, name: displayName(call.name) };
  if (tickets.every((t) => t.status === 'SERVED')) await emitEvent(tx, ctx, 'pickup.collected', payload);
  else if (tickets.every((t) => t.status === 'READY')) await emitEvent(tx, ctx, 'pickup.ready', payload);
}
