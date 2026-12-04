import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { notificationsService } from '../../../core/notifications/notifications.service.js';
import { repriceOrder } from '../../../core/orders/orders.pricing.js';
import { takePaymentsTx } from '../../../core/payments/payments.service.js';
import { writeAudit } from '../../../core/audit/audit.service.js';

/** Online order picking (click & collect / delivery): pick list per order, picked qty, substitutions, completion. */
export const pickingService = {
  /** Pick lists with their order (number, channel, customer, notes, total) for the picking screen. */
  list: (ctx, { status }) => withTenant(ctx, async (tx) => {
    const picks = await tx.retailPickingOrder.findMany({ where: { businessId: ctx.businessId, ...(status ? { status } : { status: { in: ['pending', 'picking', 'completed'] } }) }, orderBy: { createdAt: 'asc' }, take: 200 });
    const orders = await tx.order.findMany({ where: { businessId: ctx.businessId, id: { in: picks.map((p) => p.orderId) } }, select: { id: true, number: true, channel: true, customerName: true, customerPhone: true, notes: true, totalCents: true, status: true, externalRef: true, createdAt: true } });
    const byId = new Map(orders.map((o) => [o.id, o]));
    return { data: picks.map((p) => ({ ...p, order: byId.get(p.orderId) || null })) };
  }),
  create: (ctx, { orderId }) => withTenant(ctx, async (tx) => {
    const o = await tx.order.findFirst({ where: { id: orderId, businessId: ctx.businessId }, include: { lines: { where: { status: 'ACTIVE' } } } });
    if (!o) throw new NotFoundError('Order');
    if (await tx.retailPickingOrder.findFirst({ where: { businessId: ctx.businessId, orderId } })) throw new BusinessRuleError('A pick list already exists for this order.', 'PICK_EXISTS');
    const lines = o.lines.map((l) => ({ orderLineId: l.id, productId: l.productId, name: l.name, quantity: Number(l.quantity), pickedQty: 0, substitute: null, status: 'pending' }));
    return { data: await tx.retailPickingOrder.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, orderId, lines } }) };
  }),
  pick: (ctx, id, { orderLineId, pickedQty, substitute }) => withTenant(ctx, async (tx) => {
    const p = await tx.retailPickingOrder.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!p) throw new NotFoundError('Pick list');
    if (p.status === 'completed') throw new BusinessRuleError('This pick list is complete.', 'PICK_DONE');
    const lines = p.lines.map((l) => (l.orderLineId === orderLineId ? { ...l, pickedQty, substitute: substitute || null, status: pickedQty >= l.quantity ? 'picked' : pickedQty > 0 || substitute ? 'partial' : 'missing' } : l));
    if (!lines.some((l) => l.orderLineId === orderLineId)) throw new NotFoundError('Pick line');
    return { data: await tx.retailPickingOrder.update({ where: { id }, data: { lines, status: 'picking', pickerId: p.pickerId || ctx.userId, startedAt: p.startedAt || new Date() } }) };
  }),
  complete: (ctx, id) => withTenant(ctx, async (tx) => {
    const p = await tx.retailPickingOrder.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!p) throw new NotFoundError('Pick list');
    const short = p.lines.filter((l) => l.status !== 'picked');
    const out = await tx.retailPickingOrder.update({ where: { id }, data: { status: 'completed', completedAt: new Date() } });
    await emitEvent(tx, ctx, 'picking.completed', { pickId: id, orderId: p.orderId, short: short.length });
    await notificationsService.notify(tx, ctx, { type: 'picking.completed', title: 'Online order picked', body: short.length ? `${short.length} item(s) short or substituted` : 'All items picked', data: { orderId: p.orderId } });
    return { data: { ...out, shortLines: short } };
  }),

  /**
   * Hand over a completed pick: items not found come off the bill (short picks reduced, missing ones voided). A
   * marketplace order is then settled by the marketplace (MARKETPLACE payment); a click & collect order stays open
   * to be paid at the till.
   */
  handover: (ctx, id) => withTenant(ctx, async (tx) => {
    const p = await tx.retailPickingOrder.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!p) throw new NotFoundError('Pick list');
    if (p.status !== 'completed') throw new BusinessRuleError('Finish picking before handing the order over.', 'PICK_NOT_DONE');
    const order = await tx.order.findFirst({ where: { id: p.orderId, businessId: ctx.businessId } });
    for (const l of p.lines) {
      if (l.pickedQty >= l.quantity) continue;
      if (l.pickedQty > 0) await tx.orderLine.update({ where: { id: l.orderLineId, businessId: ctx.businessId }, data: { quantity: l.pickedQty } });
      else await tx.orderLine.update({ where: { id: l.orderLineId, businessId: ctx.businessId }, data: { status: 'VOIDED', voidReason: 'Not in stock when picked', voidedById: ctx.userId } });
    }
    const priced = await repriceOrder(tx, ctx, p.orderId);
    let paid = null;
    const m = order.meta?.marketplace;
    if (m && priced.totalCents > priced.paidCents) paid = await takePaymentsTx(tx, ctx, p.orderId, [{ method: 'MARKETPLACE', amountCents: priced.totalCents - priced.paidCents, reference: `${m.provider}:${m.ref}` }]);
    await tx.retailPickingOrder.update({ where: { id }, data: { status: 'handed_over' } });
    await writeAudit(tx, ctx, 'picking.handed_over', { entity: 'order', entityId: p.orderId, after: { totalCents: priced.totalCents, settledBy: m ? m.provider : null, short: p.lines.filter((l) => l.pickedQty < l.quantity).length } });
    return { data: { orderId: p.orderId, totalCents: priced.totalCents, status: paid?.order?.status || priced.status, settledBy: m?.provider || null } };
  }),
};
