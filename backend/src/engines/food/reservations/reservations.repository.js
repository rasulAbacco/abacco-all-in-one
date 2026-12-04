export const reservationsRepository = {
  list: (tx, ctx, { start, end, statuses }) => tx.foodReservation.findMany({ where: { businessId: ctx.businessId, reservedFor: { gte: start, lt: end }, ...(statuses ? { status: { in: statuses } } : {}) }, orderBy: { reservedFor: 'asc' } }),
  get: (tx, ctx, id) => tx.foodReservation.findFirst({ where: { id, businessId: ctx.businessId } }),
  create: (tx, ctx, data) => tx.foodReservation.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId } }),
  update: (tx, ctx, id, data) => tx.foodReservation.update({ where: { id, businessId: ctx.businessId }, data }),
  overlapping: (tx, ctx, { tableIds, start, end, exceptId }) => tx.foodReservation.findMany({ where: { businessId: ctx.businessId, ...(tableIds ? { tableId: { in: tableIds } } : { tableId: { not: null } }), status: { in: ['BOOKED', 'CONFIRMED', 'SEATED'] }, reservedFor: { lt: end, gte: new Date(start.getTime() - 12 * 3600000) }, ...(exceptId ? { id: { not: exceptId } } : {}) } }),
  table: (tx, ctx, id) => tx.foodTable.findFirst({ where: { id, businessId: ctx.businessId, isActive: true } }),
  tables: (tx, ctx) => tx.foodTable.findMany({ where: { businessId: ctx.businessId, isActive: true }, orderBy: [{ capacity: 'asc' }, { name: 'asc' }], select: { id: true, name: true, capacity: true, areaId: true, status: true, currentOrderId: true } }),
};
