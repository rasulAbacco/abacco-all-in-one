import { cursorArgs, paginate } from '../../shared/utils/pagination.js';

export const notificationsRepository = {
  create: (tx, data) => tx.notification.create({ data }),
  async listForUser(tx, ctx, { limit = 30, cursor, unread }) {
    const rows = await tx.notification.findMany({
      where: { businessId: ctx.businessId, OR: [{ userId: ctx.userId }, { userId: null }], ...(unread ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' }, ...cursorArgs({ limit, cursor }),
    });
    return paginate(rows, limit);
  },
  unreadCount: (tx, ctx) => tx.notification.count({ where: { businessId: ctx.businessId, OR: [{ userId: ctx.userId }, { userId: null }], readAt: null } }),
  markRead: (tx, ctx, ids) => tx.notification.updateMany({ where: { businessId: ctx.businessId, id: { in: ids } }, data: { readAt: new Date(), status: 'read' } }),
  markAllRead: (tx, ctx) => tx.notification.updateMany({ where: { businessId: ctx.businessId, OR: [{ userId: ctx.userId }, { userId: null }], readAt: null }, data: { readAt: new Date(), status: 'read' } }),
};
