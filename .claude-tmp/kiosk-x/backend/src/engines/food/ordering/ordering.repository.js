const OPEN = ['OPEN', 'HELD', 'PARTIALLY_PAID'];

export const orderingRepository = {
  /**
   * Bills without a table for the POS Table View: every open takeaway / delivery / tab bill, plus takeaway and
   * delivery orders paid up front in the last `hours` (they stay on screen until the kitchen serves them).
   */
  activeOrders: (tx, ctx, { kitchenFirstTypes, selfOrderChannels = [], since }) => tx.order.findMany({
    where: {
      businessId: ctx.businessId, tableId: null,
      OR: [
        { status: { in: OPEN } },
        { status: 'PAID', orderType: { in: kitchenFirstTypes }, createdAt: { gte: since } },
        // Self-order (kiosk / table-less QR) orders paid at the counter stay until the kitchen serves them, dine-in too.
        { status: 'PAID', channel: { in: selfOrderChannels }, createdAt: { gte: since } },
      ],
    },
    orderBy: { createdAt: 'asc' },
    take: 300,
    select: {
      id: true, number: true, orderType: true, status: true, holdLabel: true, customerName: true, customerPhone: true,
      totalCents: true, paidCents: true, createdAt: true, tableId: true, channel: true, meta: true,
      lines: { where: { status: 'ACTIVE' }, select: { quantity: true, sentAt: true } },
    },
  }),
};
