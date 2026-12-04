import { createRepository } from '../../shared/db/repository.js';

export const staffRepository = {
  ...createRepository('staffProfile', { softDelete: false, searchFields: ['name', 'employeeCode', 'phone', 'email'], defaultOrder: { name: 'asc' } }),
  byUser: (tx, ctx, userId) => tx.staffProfile.findFirst({ where: { businessId: ctx.businessId, userId } }),
  openEntry: (tx, ctx, staffId) => tx.timeEntry.findFirst({ where: { businessId: ctx.businessId, staffId, clockOutAt: null }, orderBy: { clockInAt: 'desc' } }),
  entry: (tx, ctx, id) => tx.timeEntry.findFirst({ where: { id, businessId: ctx.businessId } }),
  createEntry: (tx, ctx, data) => tx.timeEntry.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateEntry: (tx, ctx, id, data) => tx.timeEntry.update({ where: { id, businessId: ctx.businessId }, data }),
  entries: (tx, ctx, start, end, staffId) => tx.timeEntry.findMany({ where: { businessId: ctx.businessId, clockInAt: { gte: start, lt: end }, ...(staffId ? { staffId } : {}) }, orderBy: { clockInAt: 'desc' } }),
  shifts: (tx, ctx, start, end, staffId) => tx.shift.findMany({ where: { businessId: ctx.businessId, startsAt: { gte: start, lt: end }, ...(staffId ? { staffId } : {}) }, orderBy: { startsAt: 'asc' } }),
  shift: (tx, ctx, id) => tx.shift.findFirst({ where: { id, businessId: ctx.businessId } }),
  overlapping: (tx, ctx, staffId, startsAt, endsAt, exceptId) => tx.shift.findFirst({ where: { businessId: ctx.businessId, staffId, status: { not: 'cancelled' }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, ...(exceptId ? { id: { not: exceptId } } : {}) } }),
  createShift: (tx, ctx, data) => tx.shift.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateShift: (tx, ctx, id, data) => tx.shift.update({ where: { id, businessId: ctx.businessId }, data }),
  leaves: (tx, ctx, { status, staffId }) => tx.leaveRequest.findMany({ where: { businessId: ctx.businessId, ...(status ? { status } : {}), ...(staffId ? { staffId } : {}) }, orderBy: { createdAt: 'desc' }, take: 200 }),
  leave: (tx, ctx, id) => tx.leaveRequest.findFirst({ where: { id, businessId: ctx.businessId } }),
  createLeave: (tx, ctx, data) => tx.leaveRequest.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateLeave: (tx, ctx, id, data) => tx.leaveRequest.update({ where: { id, businessId: ctx.businessId }, data }),
  serverSales: (tx, ctx, start, end) => tx.$queryRaw`
    SELECT server_id AS "userId", COUNT(*)::int AS orders, COALESCE(SUM(total_cents - refunded_cents),0)::bigint AS "salesCents", COALESCE(SUM(tip_cents),0)::bigint AS "tipsCents"
    FROM core.orders WHERE business_id = ${ctx.businessId}::uuid AND status IN ('PAID','PARTIALLY_REFUNDED','REFUNDED') AND closed_at >= ${start} AND closed_at < ${end}
    GROUP BY server_id`,
};
