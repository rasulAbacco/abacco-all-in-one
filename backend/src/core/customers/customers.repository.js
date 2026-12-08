import { createRepository } from '../../shared/db/repository.js';

export const customersRepository = {
  ...createRepository('customer', { searchFields: ['name', 'phone', 'email', 'company'], defaultOrder: { name: 'asc' } }),
  byPhone: (tx, ctx, phone) => tx.customer.findFirst({ where: { businessId: ctx.businessId, deletedAt: null, phone } }),
  orders: (tx, ctx, customerId) => tx.order.findMany({ where: { businessId: ctx.businessId, customerId }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, number: true, status: true, totalCents: true, orderType: true, createdAt: true } }),
  ledger: (tx, ctx, customerId) => tx.customerLedger.findMany({ where: { businessId: ctx.businessId, customerId }, orderBy: { createdAt: 'desc' }, take: 100 }),
  lock: (tx, ctx, id) => tx.$queryRaw`SELECT id, loyalty_points, house_balance_cents, stamp_count, credit_limit_cents FROM core.customers WHERE id = ${id}::uuid AND business_id = ${ctx.businessId}::uuid FOR UPDATE`,
};
