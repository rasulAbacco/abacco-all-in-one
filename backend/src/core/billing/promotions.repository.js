/** Promotions + store coupons persistence (tenant-scoped; RLS also applies). */
export const promotionsRepository = {
  list: (tx, ctx) => tx.promotion.findMany({ where: { businessId: ctx.businessId }, orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }], take: 500 }),
  get: (tx, ctx, id) => tx.promotion.findFirst({ where: { id, businessId: ctx.businessId } }),
  /** Switched on and not ended: what the till and the server price with (start dates are checked by the engine). */
  current: (tx, ctx, now = new Date()) => tx.promotion.findMany({ where: { businessId: ctx.businessId, isActive: true, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, take: 1000 }),
  create: (tx, ctx, data) => tx.promotion.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId } }),
  update: (tx, ctx, id, data) => tx.promotion.update({ where: { id, businessId: ctx.businessId }, data }),
  products: (tx, ctx, ids) => tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: ids }, deletedAt: null }, select: { id: true } }),
  categories: (tx, ctx, ids) => tx.category.findMany({ where: { businessId: ctx.businessId, id: { in: ids } }, select: { id: true } }),

  coupons: (tx, ctx) => tx.promoCoupon.findMany({ where: { businessId: ctx.businessId }, orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }], take: 500 }),
  coupon: (tx, ctx, id) => tx.promoCoupon.findFirst({ where: { id, businessId: ctx.businessId } }),
  couponByCode: (tx, ctx, code) => tx.promoCoupon.findFirst({ where: { businessId: ctx.businessId, code: String(code).trim().toUpperCase() } }),
  createCoupon: (tx, ctx, data) => tx.promoCoupon.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId } }),
  updateCoupon: (tx, ctx, id, data) => tx.promoCoupon.update({ where: { id, businessId: ctx.businessId }, data }),
  /** Bills that used the coupon (voided bills give the use back). */
  couponUses: (tx, ctx, couponId, exceptOrderId) => tx.order.count({ where: { businessId: ctx.businessId, couponId, status: { notIn: ['VOIDED', 'MERGED'] }, ...(exceptOrderId ? { id: { not: exceptOrderId } } : {}) } }),
  couponUseCounts: (tx, ctx) => tx.order.groupBy({ by: ['couponId'], where: { businessId: ctx.businessId, couponId: { not: null }, status: { notIn: ['VOIDED', 'MERGED'] } }, _count: { _all: true } }),
};
