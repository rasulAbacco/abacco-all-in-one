import { cursorArgs, paginate } from '../../shared/utils/pagination.js';

export const auditRepository = {
  create: (tx, data) => tx.auditLog.create({ data }),
  async list(tx, ctx, { limit, cursor, entity, userId, action }) {
    const rows = await tx.auditLog.findMany({
      where: { businessId: ctx.businessId, ...(entity ? { entity } : {}), ...(userId ? { userId } : {}), ...(action ? { action: { startsWith: action } } : {}) },
      orderBy: { createdAt: 'desc' }, ...cursorArgs({ limit, cursor }),
    });
    return paginate(rows, limit);
  },
};
