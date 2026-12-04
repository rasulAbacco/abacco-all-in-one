/**
 * Generic tenant repository helpers (Prisma only, no business rules).
 * Every call receives `tx` from withTenant(); filters always include businessId (RLS checks it again).
 */
import { cursorArgs, paginate } from '../utils/pagination.js';

export function createRepository(model, { softDelete = true, searchFields = ['name'], defaultOrder = { createdAt: 'desc' } } = {}) {
  const where = (ctx, extra = {}) => ({ businessId: ctx.businessId, ...(softDelete ? { deletedAt: null } : {}), ...extra });
  return {
    where,
    async list(tx, ctx, { limit = 50, cursor, q, filters = {}, orderBy = defaultOrder, include, select } = {}) {
      const search = q ? { OR: searchFields.map((f) => ({ [f]: { contains: q, mode: 'insensitive' } })) } : {};
      const rows = await tx[model].findMany({ where: where(ctx, { ...filters, ...search }), orderBy, include, select, ...cursorArgs({ limit, cursor }) });
      return paginate(rows, limit);
    },
    findAll: (tx, ctx, filters = {}, opts = {}) => tx[model].findMany({ where: where(ctx, filters), orderBy: opts.orderBy || defaultOrder, include: opts.include }),
    findById: (tx, ctx, id, opts = {}) => tx[model].findFirst({ where: where(ctx, { id }), ...opts }),
    create: (tx, ctx, data, opts = {}) => tx[model].create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId }, ...opts }),
    update: (tx, ctx, id, data, opts = {}) => tx[model].update({ where: { id, businessId: ctx.businessId }, data, ...opts }),
    remove: (tx, ctx, id) => (softDelete
      ? tx[model].update({ where: { id, businessId: ctx.businessId }, data: { deletedAt: new Date(), isActive: false } })
      : tx[model].delete({ where: { id, businessId: ctx.businessId } })),
    count: (tx, ctx, filters = {}) => tx[model].count({ where: where(ctx, filters) }),
  };
}
