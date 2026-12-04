/** Payments, gift cards and the customer ledger (owned by the payments feature). */
export const paymentsRepository = {
  createPayment: (tx, ctx, data) => tx.payment.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  payment: (tx, ctx, id) => tx.payment.findFirst({ where: { id, businessId: ctx.businessId } }),
  updatePayment: (tx, ctx, id, data) => tx.payment.update({ where: { id, businessId: ctx.businessId }, data }),
  giftCardForUpdate: (tx, ctx, code) => tx.$queryRaw`SELECT id, balance_cents, is_active FROM core.gift_cards WHERE business_id = ${ctx.businessId}::uuid AND code = ${code} FOR UPDATE`,
  updateGiftCard: (tx, ctx, id, balanceCents) => tx.giftCard.update({ where: { id, businessId: ctx.businessId }, data: { balanceCents } }),
  ledgerEntry: (tx, ctx, data) => tx.customerLedger.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, userId: ctx.userId } }),
  paymentMethods: (tx, ctx) => tx.paymentMethodConfig.findMany({ where: { businessId: ctx.businessId } }),
  customer: (tx, ctx, id) => tx.customer.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null } }),
};
