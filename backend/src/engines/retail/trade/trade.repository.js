/** Data access for trade accounts and quotes (retail schema). Customer balances are read, never written, here. */
export const tradeRepository = {
  accounts: (tx, ctx, { activeOnly = false } = {}) => tx.retailTradeAccount.findMany({ where: { businessId: ctx.businessId, ...(activeOnly ? { isActive: true } : {}) }, orderBy: { createdAt: 'asc' }, take: 1000 }),
  account: (tx, ctx, customerId) => tx.retailTradeAccount.findFirst({ where: { businessId: ctx.businessId, customerId } }),
  activeAccount: (tx, ctx, customerId) => tx.retailTradeAccount.findFirst({ where: { businessId: ctx.businessId, customerId, isActive: true } }),
  upsertAccount: (tx, ctx, customerId, data) => tx.retailTradeAccount.upsert({
    where: { businessId_customerId: { businessId: ctx.businessId, customerId } },
    update: data,
    create: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, customerId, createdById: ctx.userId },
  }),
  customers: (tx, ctx, ids) => tx.customer.findMany({ where: { businessId: ctx.businessId, id: { in: ids }, deletedAt: null }, select: { id: true, code: true, name: true, company: true, phone: true, email: true, taxId: true, address: true, creditLimitCents: true, houseBalanceCents: true, lastVisitAt: true, priceTier: true } }),
  customer: (tx, ctx, id) => tx.customer.findFirst({ where: { businessId: ctx.businessId, id, deletedAt: null } }),
  houseLedger: (tx, ctx, customerIds, { from, to } = {}) => tx.customerLedger.findMany({
    where: { businessId: ctx.businessId, customerId: { in: customerIds }, ledger: 'house', ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 20000,
  }),

  quotes: (tx, ctx, { status, customerId, q }) => tx.retailQuote.findMany({
    where: {
      businessId: ctx.businessId, ...(status ? { status } : {}), ...(customerId ? { customerId } : {}),
      ...(q ? { OR: [{ number: { contains: q, mode: 'insensitive' } }, { customerName: { contains: q, mode: 'insensitive' } }] } : {}),
    },
    orderBy: { createdAt: 'desc' }, take: 300,
  }),
  quote: (tx, ctx, id) => tx.retailQuote.findFirst({ where: { businessId: ctx.businessId, id } }),
  createQuote: (tx, ctx, data) => tx.retailQuote.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId } }),
  updateQuote: (tx, ctx, id, data) => tx.retailQuote.update({ where: { id }, data }),
  /** Claims an open quote for conversion (one winner even if two clerks press Convert at once). */
  claimForConvert: (tx, ctx, id, statuses) => tx.retailQuote.updateMany({ where: { businessId: ctx.businessId, id, status: { in: statuses } }, data: { status: 'converted', convertedAt: new Date() } }),
};
