export const crmRepository = {
  createNote: (tx, ctx, data) => tx.customerNote.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, userId: ctx.userId } }),
  updateNote: (tx, ctx, id, data) => tx.customerNote.update({ where: { id, businessId: ctx.businessId }, data }),
  feedback: (tx, ctx) => tx.customerNote.findMany({ where: { businessId: ctx.businessId, kind: { in: ['feedback', 'complaint'] } }, orderBy: { createdAt: 'desc' }, take: 200, include: { customer: { select: { id: true, name: true, phone: true } } } }),
  reminders: (tx, ctx) => tx.customerNote.findMany({ where: { businessId: ctx.businessId, kind: 'reminder', status: { not: 'done' } }, orderBy: { dueAt: 'asc' }, take: 200, include: { customer: { select: { id: true, name: true } } } }),
  dues: (tx, ctx) => tx.customer.findMany({ where: { businessId: ctx.businessId, deletedAt: null, houseBalanceCents: { gt: 0 } }, orderBy: { houseBalanceCents: 'desc' }, select: { id: true, name: true, phone: true, houseBalanceCents: true, creditLimitCents: true, lastVisitAt: true } }),
  customer: (tx, ctx, id) => tx.customer.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null } }),
};
