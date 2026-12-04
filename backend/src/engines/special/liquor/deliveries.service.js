import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, ForbiddenError, NotFoundError } from '../../../shared/errors/index.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { can } from '../../../shared/middleware/authorize.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { writeAudit } from '../../../core/audit/audit.service.js';

const FLOW = { scheduled: ['out_for_delivery', 'cancelled'], out_for_delivery: ['delivered', 'failed'], failed: ['scheduled', 'cancelled'], delivered: [], cancelled: [] };
const asDate = (s) => new Date(`${s}T00:00:00.000Z`);

export const routesService = {
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.liquorRoute.findMany({ where: { businessId: ctx.businessId }, orderBy: [{ dayOfWeek: 'asc' }, { name: 'asc' }] }) })),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    if (input.driverId && !(await tx.userBusinessAccess.findFirst({ where: { businessId: ctx.businessId, userId: input.driverId } }))) throw new NotFoundError('Driver');
    return { data: await tx.liquorRoute.create({ data: { ...input, accountId: ctx.accountId, businessId: ctx.businessId } }) };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    if (!(await tx.liquorRoute.findFirst({ where: { id, businessId: ctx.businessId } }))) throw new NotFoundError('Route');
    return { data: await tx.liquorRoute.update({ where: { id }, data: input }) };
  }),
};

export const deliveriesService = {
  /** Drivers (no route management permission) only see deliveries on their own routes. */
  list: (ctx, { date, status, routeId }) => withTenant(ctx, async (tx) => {
    const where = { businessId: ctx.businessId, ...(date ? { scheduledOn: asDate(date) } : {}), ...(status ? { status } : {}), ...(routeId ? { routeId } : {}) };
    if (!can(ctx, 'liquor.route.manage')) where.route = { driverId: ctx.userId };
    return { data: await tx.liquorDelivery.findMany({ where, include: { route: { select: { name: true, driverId: true } } }, orderBy: [{ scheduledOn: 'asc' }, { number: 'asc' }], take: 500 }) };
  }),
  create: (ctx, { orderId, routeId, scheduledOn }) => withTenant(ctx, async (tx) => {
    const order = await tx.order.findFirst({ where: { id: orderId, businessId: ctx.businessId } });
    if (!order) throw new NotFoundError('Order');
    if (['VOIDED', 'REFUNDED', 'MERGED'].includes(order.status)) throw new BusinessRuleError(`A ${order.status} order cannot be delivered.`, 'ORDER_NOT_DELIVERABLE');
    if (routeId && !(await tx.liquorRoute.findFirst({ where: { id: routeId, businessId: ctx.businessId, isActive: true } }))) throw new NotFoundError('Route');
    if (await tx.liquorDelivery.findFirst({ where: { businessId: ctx.businessId, orderId, status: { in: ['scheduled', 'out_for_delivery'] } } })) throw new ConflictError('This order already has an open delivery.', 'DELIVERY_EXISTS');
    const number = await nextNumber(tx, ctx.businessId, 'liquor_delivery', 'DLV');
    const d = await tx.liquorDelivery.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, number, orderId, routeId, customerId: order.customerId, scheduledOn: asDate(scheduledOn) } });
    return { data: d };
  }),
  /** Status changes. Delivering needs proof: who received it and that their licence was sighted. */
  setStatus: (ctx, id, { status, routeId, scheduledOn, proof }) => withTenant(ctx, async (tx) => {
    const d = await tx.liquorDelivery.findFirst({ where: { id, businessId: ctx.businessId }, include: { route: true } });
    if (!d) throw new NotFoundError('Delivery');
    if (!can(ctx, 'liquor.route.manage') && d.route?.driverId !== ctx.userId) throw new ForbiddenError('This delivery is on another driver\'s route.');
    if (!FLOW[d.status].includes(status)) throw new BusinessRuleError(`Cannot move a ${d.status} delivery to ${status}.`, 'BAD_DELIVERY_TRANSITION');
    if (status === 'delivered' && (!proof?.receivedBy || proof.licenceSighted !== true)) throw new BusinessRuleError('Record who received the delivery and confirm their licence was sighted.', 'PROOF_REQUIRED');
    if (status === 'failed' && !proof?.reason) throw new BusinessRuleError('Give a reason for the failed delivery.', 'REASON_REQUIRED');
    const out = await tx.liquorDelivery.update({ where: { id }, data: { status, ...(routeId ? { routeId } : {}), ...(scheduledOn ? { scheduledOn: asDate(scheduledOn) } : {}), ...(proof ? { proof: { ...d.proof, ...proof, by: ctx.userId, at: new Date().toISOString() } } : {}), ...(status === 'delivered' ? { deliveredAt: new Date() } : {}) } });
    await writeAudit(tx, ctx, `liquor.delivery.${status}`, { entity: 'liquor_delivery', entityId: id, before: { status: d.status }, after: { status } });
    await emitEvent(tx, ctx, 'liquor.delivery.status', { id, number: d.number, status });
    return { data: out };
  }),
};
