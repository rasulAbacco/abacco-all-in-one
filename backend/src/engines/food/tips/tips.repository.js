export const tipsRepository = {
  tipPayments: (tx, ctx, start, end) => tx.payment.findMany({ where: { businessId: ctx.businessId, status: 'captured', tipCents: { gt: 0 }, createdAt: { gte: start, lt: end } }, select: { id: true, method: true, tipCents: true, orderId: true, receivedById: true, createdAt: true } }),
  orderServers: (tx, ctx, ids) => tx.order.findMany({ where: { businessId: ctx.businessId, id: { in: ids } }, select: { id: true, serverId: true } }),
  timeEntries: (tx, ctx, start, end) => tx.timeEntry.findMany({ where: { businessId: ctx.businessId, clockInAt: { gte: start, lt: end }, clockOutAt: { not: null } } }),
  staff: (tx, ctx) => tx.staffProfile.findMany({ where: { businessId: ctx.businessId }, select: { id: true, userId: true, name: true, position: true, status: true } }),
  users: (tx, ctx, ids) => tx.user.findMany({ where: { id: { in: ids }, accountId: ctx.accountId }, select: { id: true, name: true } }),
  overlapping: (tx, ctx, start, end) => tx.foodTipDistribution.findFirst({ where: { businessId: ctx.businessId, periodFrom: { lt: end }, periodTo: { gt: start } } }),
  create: (tx, ctx, data, lines) => tx.foodTipDistribution.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId, lines: { create: lines.map((l) => ({ ...l, accountId: ctx.accountId, businessId: ctx.businessId })) } }, include: { lines: true } }),
  list: (tx, ctx) => tx.foodTipDistribution.findMany({ where: { businessId: ctx.businessId }, orderBy: { periodFrom: 'desc' }, take: 100 }),
  get: (tx, ctx, id) => tx.foodTipDistribution.findFirst({ where: { id, businessId: ctx.businessId }, include: { lines: true } }),
};
