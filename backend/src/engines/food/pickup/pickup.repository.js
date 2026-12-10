/** Pickup screen reads and writes (orders of today and their pickup state in order.meta.pickup). */
export const pickupRepository = {
  /** Today's numbered orders with no table (newest 400), with what is on them. */
  recentOrders: (tx, ctx, since) => tx.order.findMany({
    where: { businessId: ctx.businessId, createdAt: { gte: since }, tableId: null, status: { notIn: ['VOIDED', 'MERGED'] } },
    select: { id: true, number: true, status: true, orderType: true, channel: true, tableId: true, customerName: true, meta: true, createdAt: true, lines: { where: { status: 'ACTIVE' }, select: { name: true, quantity: true, modifiers: true } } },
    orderBy: { createdAt: 'asc' }, take: 400,
  }),
  order: (tx, ctx, id) => tx.order.findFirst({ where: { id, businessId: ctx.businessId }, select: { id: true, number: true, status: true, meta: true, tableId: true, orderType: true, channel: true } }),
  liveTickets: (tx, ctx, orderId) => tx.foodKdsTicket.findMany({ where: { businessId: ctx.businessId, orderId, status: { not: 'CANCELLED' } }, select: { id: true, status: true } }),
  /** Merges `patch` into order.meta.pickup (null values clear a field). */
  setPickup: async (tx, ctx, order, patch) => {
    const pickup = { ...(order.meta?.pickup || {}), ...patch };
    for (const k of Object.keys(pickup)) if (pickup[k] === null) delete pickup[k];
    return tx.order.update({ where: { id: order.id }, data: { meta: { ...(order.meta || {}), pickup } }, select: { id: true, meta: true } });
  },
};
