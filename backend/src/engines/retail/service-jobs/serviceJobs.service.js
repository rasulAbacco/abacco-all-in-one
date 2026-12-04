import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { createOrderTx } from '../../../core/orders/orders.service.js';
import { notificationsService } from '../../../core/notifications/notifications.service.js';

/** Repairs / workshop jobs (hardware key cutting & tool repair, sports stringing & bike service). */
const FLOW = { received: ['in_progress', 'waiting_parts', 'cancelled'], in_progress: ['waiting_parts', 'ready', 'cancelled'], waiting_parts: ['in_progress', 'cancelled'], ready: ['collected'], collected: [], cancelled: [] };

export const serviceJobsService = {
  list: (ctx, { status }) => withTenant(ctx, async (tx) => ({ data: await tx.retailServiceJob.findMany({ where: { businessId: ctx.businessId, ...(status ? { status } : { status: { notIn: ['collected', 'cancelled'] } }) }, orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }], take: 300 }) })),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    if (input.customerId && !(await tx.customer.findFirst({ where: { id: input.customerId, businessId: ctx.businessId } }))) throw new NotFoundError('Customer');
    const number = await nextNumber(tx, ctx.businessId, 'service_job', 'SJ');
    return { data: await tx.retailServiceJob.create({ data: { ...input, dueAt: input.dueAt ? new Date(input.dueAt) : null, number, accountId: ctx.accountId, businessId: ctx.businessId } }) };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const j = await tx.retailServiceJob.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!j) throw new NotFoundError('Service job');
    if (input.status && input.status !== j.status && !FLOW[j.status].includes(input.status)) throw new BusinessRuleError(`Cannot move a ${j.status} job to ${input.status}.`, 'BAD_JOB_TRANSITION');
    if (input.status === 'collected') throw new BusinessRuleError('Bill the job to mark it collected.', 'USE_BILL');
    const out = await tx.retailServiceJob.update({ where: { id }, data: { ...input, ...(input.dueAt ? { dueAt: new Date(input.dueAt) } : {}) } });
    if (input.status === 'ready') await notificationsService.notify(tx, ctx, { type: 'service.ready', title: `${j.number} ready for collection`, body: `${j.title} for ${j.customerName || 'customer'}`, data: { jobId: id } });
    return { data: out };
  }),
  /** Bill a ready job: creates a sale with the quoted service (open item) plus any parts, marks collected. */
  bill: (ctx, id, { lines = [], registerId }) => withTenant(ctx, async (tx) => {
    const j = await tx.retailServiceJob.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!j) throw new NotFoundError('Service job');
    if (j.status !== 'ready') throw new BusinessRuleError('Only ready jobs can be billed.', 'JOB_NOT_READY');
    const serviceLine = j.quoteCents > 0 ? [{ name: `Service: ${j.title}`, quantity: 1, priceOverrideCents: j.quoteCents, modifierIds: [] }] : [];
    const { order } = await createOrderTx(tx, ctx, { orderType: 'SERVICE', channel: 'pos', registerId, customerId: j.customerId, customerName: j.customerName, lines: [...serviceLine, ...lines], extraChargesCents: 0, meta: { serviceJobId: id, serviceJobNumber: j.number } });
    await tx.retailServiceJob.update({ where: { id }, data: { status: 'collected', orderId: order.id } });
    return { data: order };
  }),
};
