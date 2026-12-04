/** Reads the self-order feature needs that no other food feature exposes (orders of this business, by id). */
export const kioskRepository = {
  /** A self-order order for the guest status screen (no staff names, no payment details). */
  order: (tx, ctx, id) => tx.order.findFirst({
    where: { id, businessId: ctx.businessId },
    select: {
      id: true, number: true, orderType: true, status: true, channel: true, tableId: true, customerName: true, createdAt: true, meta: true,
      subtotalCents: true, lineDiscountCents: true, billDiscountCents: true, serviceChargeCents: true, taxCents: true, totalCents: true, paidCents: true, promotions: true,
      lines: { where: { status: 'ACTIVE' }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, quantity: true, modifiers: true, notes: true, totalCents: true, sentAt: true, kitchenStatus: true } },
    },
  }),
};
