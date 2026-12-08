import { toPlain } from '../../../shared/db/serialize.js';

const SOLD = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const q = async (p) => toPlain(await p);

/** Counter service reads (orders, lines, stamp ledger). Report queries are raw SQL; RLS still applies inside withTenant. */
export const counterRepository = {
  /** Today's counter orders (no table) that may carry a call number. */
  recentOrders: (tx, ctx, since) => tx.order.findMany({
    where: { businessId: ctx.businessId, createdAt: { gte: since }, tableId: null, status: { notIn: ['VOIDED', 'MERGED'] } },
    select: { id: true, number: true, status: true, orderType: true, channel: true, customerName: true, meta: true, createdAt: true, lines: { where: { status: 'ACTIVE' }, select: { name: true, quantity: true, modifiers: true } } },
    orderBy: { createdAt: 'asc' }, take: 400,
  }),
  order: (tx, ctx, id) => tx.order.findFirst({ where: { id, businessId: ctx.businessId }, select: { id: true, number: true, status: true, meta: true, customerName: true } }),
  /** The customer's last paid orders here, newest first, with what they had. */
  customerOrders: (tx, ctx, customerId, take = 10) => tx.order.findMany({
    where: { businessId: ctx.businessId, customerId, status: { in: SOLD } }, orderBy: { closedAt: 'desc' }, take,
    select: { id: true, number: true, closedAt: true, lines: { where: { status: 'ACTIVE', productId: { not: null } }, select: { productId: true, variantId: true, name: true, quantity: true, modifiers: true, notes: true, compReason: true } } },
  }),
  customer: (tx, ctx, id) => tx.customer.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null }, select: { id: true, name: true, phone: true, stampCount: true } }),
  rewardLines: (tx, ctx, orderId, reason) => tx.orderLine.count({ where: { businessId: ctx.businessId, orderId, compReason: reason } }),
  markReward: (tx, ctx, lineId, reason) => tx.orderLine.update({ where: { id: lineId }, data: { discountPercent: 100, compReason: reason } }),
  stampEntries: (tx, ctx, orderId) => tx.customerLedger.findMany({ where: { businessId: ctx.businessId, ledger: 'stamps', refType: 'order', refId: orderId } }),

  // ── café report (sold orders closed in the range) ──
  bySize: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COALESCE(v.name, 'One size') AS size, SUM(l.quantity)::float AS units, COALESCE(SUM(l.net_cents),0)::bigint AS "netSalesCents"
    FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id LEFT JOIN core.product_variants v ON v.id = l.variant_id
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e} AND l.status = 'ACTIVE' AND l.product_id IS NOT NULL
    GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
  quarterHours: (tx, b, s, e, tz) => q(tx.$queryRaw`
    SELECT EXTRACT(HOUR FROM o.created_at AT TIME ZONE ${tz})::int AS hour, (FLOOR(EXTRACT(MINUTE FROM o.created_at AT TIME ZONE ${tz}) / 15) * 15)::int AS minute,
      COUNT(*)::int AS orders, COALESCE(SUM(o.total_cents - o.tax_cents - o.refunded_cents),0)::bigint AS "netSalesCents"
    FROM core.orders o WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e} GROUP BY 1, 2 ORDER BY 1, 2`),
  topItems: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT p.name, SUM(l.quantity)::float AS units, COALESCE(SUM(l.net_cents),0)::bigint AS "netSalesCents"
    FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id JOIN core.products p ON p.id = l.product_id
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e} AND l.status = 'ACTIVE'
    GROUP BY p.name ORDER BY 2 DESC LIMIT 15`),
  modifiers: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT m->>'group' AS "group", m->>'name' AS name, SUM(l.quantity)::float AS units, COALESCE(SUM(l.quantity * (m->>'priceCents')::numeric),0)::bigint AS "revenueCents"
    FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id CROSS JOIN LATERAL jsonb_array_elements(l.modifiers) m
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e} AND l.status = 'ACTIVE'
    GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 20`),
  /** Speed of service per counter order: sale → every ticket ready, and → handed over (served). */
  speed: (tx, b, s, e, tz) => q(tx.$queryRaw`
    WITH t AS (
      SELECT k.order_id, MIN(k.created_at) AS sent_at, MAX(k.ready_at) AS ready_at, MAX(k.served_at) AS served_at, BOOL_AND(k.ready_at IS NOT NULL) AS all_ready, BOOL_AND(k.served_at IS NOT NULL) AS all_served
      FROM food.food_kds_tickets k WHERE k.business_id = ${b}::uuid AND k.created_at >= ${s} AND k.created_at < ${e} AND k.status <> 'CANCELLED' GROUP BY k.order_id)
    SELECT EXTRACT(HOUR FROM o.created_at AT TIME ZONE ${tz})::int AS hour, COUNT(*)::int AS orders,
      COALESCE(AVG(EXTRACT(EPOCH FROM (t.ready_at - o.created_at))) FILTER (WHERE t.all_ready),0)::float AS "avgReadySeconds",
      COALESCE(PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (t.ready_at - o.created_at))) FILTER (WHERE t.all_ready),0)::float AS "p90ReadySeconds",
      COALESCE(AVG(EXTRACT(EPOCH FROM (t.served_at - o.created_at))) FILTER (WHERE t.all_served),0)::float AS "avgHandoffSeconds"
    FROM core.orders o JOIN t ON t.order_id = o.id
    WHERE o.business_id = ${b}::uuid AND o.table_id IS NULL AND o.status <> 'VOIDED' AND o.created_at >= ${s} AND o.created_at < ${e}
    GROUP BY ROLLUP(1) ORDER BY 1 NULLS FIRST`),
  remakes: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COUNT(DISTINCT k.id)::int AS tickets, COALESCE(SUM(i.quantity),0)::float AS items
    FROM food.food_kds_tickets k JOIN food.food_kds_ticket_items i ON i.ticket_id = k.id
    WHERE k.business_id = ${b}::uuid AND k.created_at >= ${s} AND k.created_at < ${e} AND k.notes::text LIKE '%REMAKE of %'`),
  stamps: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT type, COALESCE(SUM(amount),0)::int AS stamps, COUNT(*)::int AS entries
    FROM core.customer_ledger WHERE business_id = ${b}::uuid AND ledger = 'stamps' AND created_at >= ${s} AND created_at < ${e} GROUP BY type`),
};
