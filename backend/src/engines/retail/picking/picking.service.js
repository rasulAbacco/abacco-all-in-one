import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { notificationsService } from '../../../core/notifications/notifications.service.js';

/** Online order picking (click & collect / delivery): pick list per order, picked qty, substitutions, completion. */
export const pickingService = {
  list: (ctx, { status }) => withTenant(ctx, async (tx) => ({ data: await tx.retailPickingOrder.findMany({ where: { businessId: ctx.businessId, ...(status ? { status } : { status: { in: ['pending', 'picking'] } }) }, orderBy: { createdAt: 'asc' } }) })),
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
};
