import { Prisma } from '../../../generated/main/index.js';
import { toPlain } from '../../shared/db/serialize.js';

const SOLD = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const q = async (p) => toPlain(await p);
/**
 * Line sales net of returns: quantity already excludes refunded units, so the amount (and cost) must too, or a
 * returned item shows "0 sold" next to its full price. Refunds are priced per unit, so the share is proportional.
 */
const NET_AFTER_REFUNDS = Prisma.sql`COALESCE(SUM(CASE WHEN l.quantity > 0 THEN ROUND(l.net_cents * (l.quantity - l.refunded_qty) / l.quantity) ELSE l.net_cents END),0)::bigint`;

/** Read-only report queries (raw SQL; RLS still applies inside withTenant). */
export const reportsRepository = {
  salesTotals: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COUNT(*)::int AS orders, COALESCE(SUM(subtotal_cents),0)::bigint AS "grossCents",
      COALESCE(SUM(line_discount_cents + bill_discount_cents),0)::bigint AS "discountCents", COALESCE(SUM(tax_cents),0)::bigint AS "taxCents",
      COALESCE(SUM(service_charge_cents),0)::bigint AS "serviceChargeCents", COALESCE(SUM(total_cents),0)::bigint AS "totalCents",
      COALESCE(SUM(refunded_cents),0)::bigint AS "refundedCents", COALESCE(SUM(tip_cents),0)::bigint AS "tipsCents", COALESCE(SUM(cost_cents),0)::bigint AS "costCents",
      COALESCE(SUM(guests),0)::int AS guests
    FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${s} AND closed_at < ${e}`),
  voids: (tx, b, s, e) => q(tx.$queryRaw`SELECT COUNT(*)::int AS count FROM core.orders WHERE business_id = ${b}::uuid AND status = 'VOIDED' AND voided_at >= ${s} AND voided_at < ${e}`),
  series: (tx, b, s, e, unit, tz) => q(tx.$queryRaw`
    SELECT to_char(date_trunc(${unit}, closed_at AT TIME ZONE ${tz}), 'YYYY-MM-DD"T"HH24:MI') AS bucket, COUNT(*)::int AS orders, COALESCE(SUM(total_cents - refunded_cents),0)::bigint AS "netCents"
    FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${s} AND closed_at < ${e}
    GROUP BY 1 ORDER BY 1`),
  /** Sales by hour of day across the range (store time zone): when the store is busy, for staffing lanes. */
  byHour: (tx, b, s, e, tz) => q(tx.$queryRaw`
    SELECT EXTRACT(HOUR FROM closed_at AT TIME ZONE ${tz})::int AS hour, COUNT(*)::int AS orders, COALESCE(SUM(total_cents - refunded_cents),0)::bigint AS "netCents"
    FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${s} AND closed_at < ${e}
    GROUP BY 1 ORDER BY 1`),
  /** Basket size: units per bill (weighed items count as one unit) and lines per bill. */
  basket: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COUNT(DISTINCT o.id)::int AS orders, COALESCE(SUM(CASE WHEN l.sold_by_weight THEN 1 ELSE l.quantity - l.refunded_qty END),0)::float AS units, COUNT(l.id)::int AS lines
    FROM core.orders o JOIN core.order_lines l ON l.order_id = o.id AND l.status = 'ACTIVE'
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e}`),
  byPayment: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT p.method, COUNT(*)::int AS count, COALESCE(SUM(p.amount_cents),0)::bigint AS "amountCents"
    FROM core.payments p WHERE p.business_id = ${b}::uuid AND p.status = 'captured' AND p.created_at >= ${s} AND p.created_at < ${e}
    GROUP BY p.method ORDER BY 3 DESC`),
  byOrderType: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT order_type AS "orderType", COUNT(*)::int AS orders, COALESCE(SUM(total_cents),0)::bigint AS "totalCents"
    FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${s} AND closed_at < ${e} GROUP BY 1 ORDER BY 3 DESC`),
  byCategory: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COALESCE(c.name, 'Uncategorised') AS category, SUM(l.quantity - l.refunded_qty)::float AS quantity, ${NET_AFTER_REFUNDS} AS "netCents"
    FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id LEFT JOIN core.categories c ON c.id = l.category_id
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND l.status = 'ACTIVE' AND o.closed_at >= ${s} AND o.closed_at < ${e}
    GROUP BY 1 ORDER BY 3 DESC`),
  topProducts: (tx, b, s, e, limit) => q(tx.$queryRaw`
    SELECT l.product_id AS "productId", MAX(l.name) AS name, SUM(l.quantity - l.refunded_qty)::float AS quantity, ${NET_AFTER_REFUNDS} AS "netCents",
      COALESCE(SUM(ROUND((l.quantity - l.refunded_qty) * l.unit_cost_cents)),0)::bigint AS "costCents"
    FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND l.status = 'ACTIVE' AND o.closed_at >= ${s} AND o.closed_at < ${e}
    GROUP BY l.product_id ORDER BY 4 DESC LIMIT ${limit}`),
  byServer: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT o.server_id AS "userId", u.name, COUNT(*)::int AS orders, COALESCE(SUM(o.total_cents - o.refunded_cents),0)::bigint AS "netCents", COALESCE(SUM(o.tip_cents),0)::bigint AS "tipsCents"
    FROM core.orders o LEFT JOIN core.users u ON u.id = o.server_id
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e} GROUP BY 1, 2 ORDER BY 4 DESC`),
  taxBreakdown: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT t->>'code' AS code, MAX(t->>'name') AS name, (t->>'rate')::float AS rate, COALESCE(SUM((t->>'taxableCents')::bigint),0)::bigint AS "taxableCents", COALESCE(SUM((t->>'taxCents')::bigint),0)::bigint AS "taxCents"
    FROM core.orders o CROSS JOIN LATERAL jsonb_array_elements(o.tax_breakdown) t
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e} GROUP BY 1, 3 ORDER BY 1`),
  refunds: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT r.method, r.kind, COUNT(*)::int AS count, COALESCE(SUM(r.amount_cents),0)::bigint AS "amountCents", COALESCE(SUM(r.tax_cents),0)::bigint AS "taxCents"
    FROM core.refunds r WHERE r.business_id = ${b}::uuid AND r.created_at >= ${s} AND r.created_at < ${e} GROUP BY 1, 2`),
  refundedCost: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COALESCE(SUM(ROUND(rl.quantity * l.unit_cost_cents)),0)::bigint AS "costCents"
    FROM core.refund_lines rl JOIN core.refunds r ON r.id = rl.refund_id JOIN core.order_lines l ON l.id = rl.order_line_id
    WHERE r.business_id = ${b}::uuid AND r.restock = true AND r.created_at >= ${s} AND r.created_at < ${e}`),
  expenses: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT c.name AS category, COALESCE(SUM(x.amount_cents + x.tax_cents),0)::bigint AS "amountCents"
    FROM core.expenses x JOIN core.expense_categories c ON c.id = x.category_id
    WHERE x.business_id = ${b}::uuid AND x.status = 'approved' AND x.spent_on >= ${s}::date AND x.spent_on < ${e}::date GROUP BY 1 ORDER BY 2 DESC`),
  waste: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COALESCE(SUM(-m.quantity * m.unit_cost_cents),0)::bigint AS "costCents" FROM core.stock_movements m
    WHERE m.business_id = ${b}::uuid AND m.type = 'waste' AND m.created_at >= ${s} AND m.created_at < ${e}`),
  stockValuation: (tx, b) => q(tx.$queryRaw`
    SELECT p.id AS "productId", p.name, p.sku, c.name AS category, COALESCE(SUM(sl.quantity),0)::float AS quantity, p.low_stock_threshold::float AS "lowStockThreshold",
      COALESCE(MAX(sl.avg_cost_cents), p.cost_cents)::bigint AS "avgCostCents", ROUND(COALESCE(SUM(sl.quantity),0) * COALESCE(MAX(sl.avg_cost_cents), p.cost_cents))::bigint AS "valueCents",
      ROUND(COALESCE(SUM(sl.quantity),0) * p.price_cents)::bigint AS "retailValueCents"
    FROM core.products p LEFT JOIN core.stock_levels sl ON sl.product_id = p.id LEFT JOIN core.categories c ON c.id = p.category_id
    WHERE p.business_id = ${b}::uuid AND p.deleted_at IS NULL AND p.track_stock = true AND p.kind <> 'SERVICE'
    GROUP BY p.id, c.name ORDER BY 8 DESC`),
  movementSummary: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT type, COUNT(*)::int AS count, COALESCE(SUM(quantity),0)::float AS quantity, COALESCE(SUM(ROUND(quantity * unit_cost_cents)),0)::bigint AS "valueCents"
    FROM core.stock_movements WHERE business_id = ${b}::uuid AND created_at >= ${s} AND created_at < ${e} GROUP BY type ORDER BY type`),
  deadStock: (tx, b, s) => q(tx.$queryRaw`
    SELECT p.id AS "productId", p.name, COALESCE(SUM(sl.quantity),0)::float AS quantity
    FROM core.products p LEFT JOIN core.stock_levels sl ON sl.product_id = p.id
    WHERE p.business_id = ${b}::uuid AND p.deleted_at IS NULL AND p.track_stock = true
      AND NOT EXISTS (SELECT 1 FROM core.stock_movements m WHERE m.product_id = p.id AND m.type = 'sale' AND m.created_at >= ${s})
    GROUP BY p.id HAVING COALESCE(SUM(sl.quantity),0) > 0 ORDER BY 3 DESC LIMIT 100`),
  expiring: (tx, b, until) => q(tx.$queryRaw`
    SELECT bt.id, p.name, bt.lot_number AS "lotNumber", bt.expires_at AS "expiresAt", bt.remaining_qty::float AS "remainingQty"
    FROM core.batches bt JOIN core.products p ON p.id = bt.product_id
    WHERE bt.business_id = ${b}::uuid AND bt.remaining_qty > 0 AND bt.expires_at IS NOT NULL AND bt.expires_at <= ${until} ORDER BY bt.expires_at LIMIT 200`),
  openOrders: (tx, b) => q(tx.$queryRaw`SELECT COUNT(*)::int AS count, COALESCE(SUM(total_cents - paid_cents),0)::bigint AS "dueCents" FROM core.orders WHERE business_id = ${b}::uuid AND status IN ('OPEN','HELD','PARTIALLY_PAID')`),
  lowStockCount: (tx, b) => q(tx.$queryRaw`
    SELECT COUNT(*)::int AS count FROM core.products p JOIN core.stock_levels sl ON sl.product_id = p.id
    WHERE p.business_id = ${b}::uuid AND p.deleted_at IS NULL AND p.track_stock = true AND p.low_stock_threshold > 0 AND sl.quantity <= p.low_stock_threshold`),
  pendingExpenses: (tx, b) => q(tx.$queryRaw`SELECT COUNT(*)::int AS count FROM core.expenses WHERE business_id = ${b}::uuid AND status = 'pending'`),
  receivables: (tx, b) => q(tx.$queryRaw`SELECT COUNT(*)::int AS customers, COALESCE(SUM(house_balance_cents),0)::bigint AS "balanceCents" FROM core.customers WHERE business_id = ${b}::uuid AND house_balance_cents > 0 AND deleted_at IS NULL`),
};
