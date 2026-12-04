import { withTenant } from '../../../shared/db/transaction.js';
import { NotFoundError } from '../../../shared/errors/index.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { toPlain } from '../../../shared/db/serialize.js';

/** Delivery / aggregator channels (manual entry; marketplace APIs plug in via the Integration Hub). */
export const deliveryService = {
  channels: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.foodDeliveryChannel.findMany({ where: { businessId: ctx.businessId }, orderBy: { name: 'asc' } }) })),
  create: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await tx.foodDeliveryChannel.create({ data: { ...input, accountId: ctx.accountId, businessId: ctx.businessId } }) })),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    if (!(await tx.foodDeliveryChannel.findFirst({ where: { id, businessId: ctx.businessId } }))) throw new NotFoundError('Channel');
    return { data: await tx.foodDeliveryChannel.update({ where: { id, businessId: ctx.businessId }, data: input }) };
  }),
  /** Commission report per channel (net payout = sales − commission). */
  report: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const rows = toPlain(await tx.$queryRaw`
      SELECT c.id, c.name, c.commission_rate::float AS "commissionRate", COUNT(o.id)::int AS orders, COALESCE(SUM(o.total_cents - o.refunded_cents),0)::bigint AS "salesCents"
      FROM food.food_delivery_channels c LEFT JOIN core.orders o ON o.delivery_channel_id = c.id AND o.status IN ('PAID','PARTIALLY_REFUNDED') AND o.closed_at >= ${start} AND o.closed_at < ${end}
      WHERE c.business_id = ${ctx.businessId}::uuid GROUP BY c.id ORDER BY 5 DESC`);
    return { data: rows.map((r) => { const commission = Math.round((r.salesCents * r.commissionRate) / 100); return { ...r, commissionCents: commission, netPayoutCents: r.salesCents - commission }; }) };
  }),
};
