import { cursorArgs, paginate } from '../../shared/utils/pagination.js';
import { NotFoundError } from '../../shared/errors/index.js';

const fullInclude = {
  lines: { orderBy: { createdAt: 'asc' } },
  payments: { orderBy: { createdAt: 'asc' } },
  refunds: { orderBy: { createdAt: 'asc' }, include: { lines: true } },
  invoice: { select: { id: true, number: true, issuedAt: true } },
};

export const ordersRepository = {
  fullInclude,
  productsForPricing: (tx, ctx, ids) => tx.product.findMany({
    where: { id: { in: ids }, businessId: ctx.businessId, deletedAt: null, isActive: true },
    include: { category: { select: { taxGroupId: true } }, variants: true, bundleItems: true, modifierGroups: { orderBy: { sortOrder: 'asc' }, include: { group: { include: { modifiers: true } } } } },
  }),
  openUnpaidIds: async (tx, ctx) => (await tx.order.findMany({ where: { businessId: ctx.businessId, status: { in: ['OPEN', 'HELD'] }, paidCents: 0 }, select: { id: true }, take: 500 })).map((o) => o.id),
  products: (tx, ctx, ids) => tx.product.findMany({ where: { id: { in: ids }, businessId: ctx.businessId }, include: { bundleItems: true } }),
  async list(tx, ctx, { limit, cursor, status, orderType, q, from, to, tableId, customerId, registerId }) {
    const where = {
      businessId: ctx.businessId,
      ...(status ? { status: { in: status.split(',') } } : {}),
      ...(orderType ? { orderType } : {}), ...(tableId ? { tableId } : {}), ...(customerId ? { customerId } : {}), ...(registerId ? { registerId } : {}),
      ...(from || to ? { createdAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } } : {}),
      ...(q ? { OR: [{ number: { contains: q, mode: 'insensitive' } }, { customerName: { contains: q, mode: 'insensitive' } }, { customerPhone: { contains: q } }, { holdLabel: { contains: q, mode: 'insensitive' } }] } : {}),
    };
    const rows = await tx.order.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { _count: { select: { lines: true } } }, ...cursorArgs({ limit, cursor }) });
    return paginate(rows, limit);
  },
  get: (tx, ctx, id) => tx.order.findFirst({ where: { id, businessId: ctx.businessId }, include: fullInclude }),
  byClientId: (tx, ctx, clientId) => tx.order.findFirst({ where: { businessId: ctx.businessId, clientId }, include: fullInclude }),
  /** Row lock on the order so concurrent edits/payments serialize. */
  async getForUpdate(tx, ctx, id) {
    const locked = await tx.$queryRaw`SELECT id FROM core.orders WHERE id = ${id}::uuid AND business_id = ${ctx.businessId}::uuid FOR UPDATE`;
    if (!locked.length) throw new NotFoundError('Order');
    return tx.order.findFirst({ where: { id, businessId: ctx.businessId }, include: fullInclude });
  },
  create: (tx, ctx, data) => tx.order.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  update: (tx, ctx, id, data) => tx.order.update({ where: { id, businessId: ctx.businessId }, data }),
  createLine: (tx, ctx, orderId, data) => tx.orderLine.create({ data: { ...data, orderId, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateLine: (tx, ctx, id, data) => tx.orderLine.update({ where: { id, businessId: ctx.businessId }, data }),
  moveLines: (tx, ctx, ids, orderId) => tx.orderLine.updateMany({ where: { id: { in: ids }, businessId: ctx.businessId }, data: { orderId } }),
  createRefund: (tx, ctx, data) => tx.refund.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId }, include: { lines: true } }),
  createInvoice: (tx, ctx, data) => tx.invoice.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  customer: (tx, ctx, id) => tx.customer.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null } }),
};
