import { toPlain } from '../../../shared/db/serialize.js';

const SOLD = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const q = async (p) => toPlain(await p);
const NOT_USAGE = ['sale', 'sale_reversal', 'waste', 'PURCHASE', 'receipt', 'OPENING', 'opening', 'production', 'production_use', 'return', 'trade_in'];

/** Turns count parties (split bills of the same party are not extra turns). Read-only restaurant report queries (raw SQL; RLS still applies inside withTenant). */
export const restaurantReportsRepository = {
  totals: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COUNT(*)::int AS orders, COALESCE(SUM(total_cents - tax_cents - refunded_cents),0)::bigint AS "netSalesCents",
      COALESCE(SUM(guests) FILTER (WHERE order_type = 'DINE_IN'),0)::int AS covers, COUNT(*) FILTER (WHERE order_type = 'DINE_IN')::int AS "dineInOrders",
      COALESCE(SUM(total_cents - tax_cents - refunded_cents) FILTER (WHERE order_type = 'DINE_IN'),0)::bigint AS "dineInSalesCents",
      COALESCE(SUM(tip_cents),0)::bigint AS "tipsCents", COALESCE(SUM(service_charge_cents),0)::bigint AS "serviceChargeCents"
    FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${s} AND closed_at < ${e}`),
  byHour: (tx, b, s, e, tz) => q(tx.$queryRaw`
    SELECT EXTRACT(HOUR FROM created_at AT TIME ZONE ${tz})::int AS hour, COUNT(*)::int AS orders, COALESCE(SUM(guests),0)::int AS covers,
      COALESCE(SUM(total_cents - tax_cents - refunded_cents),0)::bigint AS "netSalesCents"
    FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${s} AND closed_at < ${e} GROUP BY 1 ORDER BY 1`),
  byOrderType: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT order_type AS "orderType", COUNT(*)::int AS orders, COALESCE(SUM(total_cents - tax_cents - refunded_cents),0)::bigint AS "netSalesCents"
    FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${s} AND closed_at < ${e} GROUP BY 1 ORDER BY 3 DESC`),
  tableTurns: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT t.id AS "tableId", t.name, t.capacity, COUNT(o.id) FILTER (WHERE o.parent_order_id IS NULL)::int AS turns, COALESCE(SUM(o.guests),0)::int AS covers,
      COALESCE(AVG(EXTRACT(EPOCH FROM (o.closed_at - o.created_at)) / 60) FILTER (WHERE o.parent_order_id IS NULL),0)::float AS "avgMinutes",
      COALESCE(SUM(o.total_cents - o.tax_cents - o.refunded_cents),0)::bigint AS "netSalesCents"
    FROM food.food_tables t LEFT JOIN core.orders o ON o.table_id = t.id AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e}
    WHERE t.business_id = ${b}::uuid AND t.is_active GROUP BY t.id ORDER BY turns DESC, t.name`),
  kitchenTimes: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT k.station_id AS "stationId", COALESCE(st.name, 'Kitchen') AS station, COALESCE(st.target_minutes, 15)::int AS "targetMinutes", COUNT(*)::int AS tickets,
      COALESCE(AVG(EXTRACT(EPOCH FROM (k.ready_at - k.created_at))),0)::float AS "avgSeconds",
      COALESCE(PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (k.ready_at - k.created_at))),0)::float AS "p90Seconds",
      COUNT(*) FILTER (WHERE EXTRACT(EPOCH FROM (k.ready_at - k.created_at)) > COALESCE(st.target_minutes, 15) * 60)::int AS late
    FROM food.food_kds_tickets k LEFT JOIN food.food_kitchen_stations st ON st.id = k.station_id
    WHERE k.business_id = ${b}::uuid AND k.ready_at IS NOT NULL AND k.created_at >= ${s} AND k.created_at < ${e} GROUP BY k.station_id, st.name, st.target_minutes ORDER BY 2`),
  voidedLines: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COALESCE(l.void_reason, 'No reason') AS reason, COUNT(*)::int AS count, COALESCE(SUM(l.line_subtotal_cents),0)::bigint AS "valueCents", COUNT(*) FILTER (WHERE l.sent_at IS NOT NULL)::int AS "afterSend"
    FROM core.order_lines l WHERE l.business_id = ${b}::uuid AND l.status = 'VOIDED' AND l.updated_at >= ${s} AND l.updated_at < ${e} GROUP BY 1 ORDER BY 3 DESC`),
  voidedOrders: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COUNT(*)::int AS count, COALESCE(SUM(subtotal_cents),0)::bigint AS "valueCents" FROM core.orders WHERE business_id = ${b}::uuid AND status = 'VOIDED' AND voided_at >= ${s} AND voided_at < ${e}`),
  comps: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT l.comp_reason AS reason, COUNT(*)::int AS count, COALESCE(SUM(l.line_subtotal_cents),0)::bigint AS "valueCents"
    FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id
    WHERE l.business_id = ${b}::uuid AND l.status = 'ACTIVE' AND l.comp_reason IS NOT NULL AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e} GROUP BY 1 ORDER BY 3 DESC`),
  labourByDay: (tx, b, s, e, tz) => q(tx.$queryRaw`
    SELECT to_char(te.clock_in_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day,
      COALESCE(SUM(GREATEST(EXTRACT(EPOCH FROM (te.clock_out_at - te.clock_in_at)) / 3600 - te.break_minutes / 60.0, 0)),0)::float AS hours,
      COALESCE(SUM(ROUND(GREATEST(EXTRACT(EPOCH FROM (te.clock_out_at - te.clock_in_at)) / 3600 - te.break_minutes / 60.0, 0) * sp.hourly_rate_cents)),0)::bigint AS "labourCents"
    FROM core.time_entries te JOIN core.staff_profiles sp ON sp.id = te.staff_id
    WHERE te.business_id = ${b}::uuid AND te.clock_out_at IS NOT NULL AND te.clock_in_at >= ${s} AND te.clock_in_at < ${e} GROUP BY 1 ORDER BY 1`),
  salesByDay: (tx, b, s, e, tz) => q(tx.$queryRaw`
    SELECT to_char(closed_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, COALESCE(SUM(total_cents - tax_cents - refunded_cents),0)::bigint AS "netSalesCents", COALESCE(SUM(guests),0)::int AS covers
    FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${s} AND closed_at < ${e} GROUP BY 1 ORDER BY 1`),
  menuItems: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT l.product_id AS "productId", MAX(l.name) AS name, MAX(c.name) AS category, SUM(l.quantity - l.refunded_qty)::float AS quantity,
      COALESCE(SUM(l.net_cents),0)::bigint AS "revenueCents", COALESCE(SUM(ROUND((l.quantity - l.refunded_qty) * l.unit_cost_cents)),0)::bigint AS "costCents"
    FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id JOIN core.products p ON p.id = l.product_id LEFT JOIN core.categories c ON c.id = p.category_id
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND l.status = 'ACTIVE' AND l.comp_reason IS NULL AND p.kind IN ('MENU_ITEM', 'BUNDLE')
      AND o.closed_at >= ${s} AND o.closed_at < ${e} GROUP BY l.product_id HAVING SUM(l.quantity - l.refunded_qty) > 0`),
  foodSales: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT COALESCE(SUM(l.net_cents),0)::bigint AS "salesCents", COALESCE(SUM(ROUND((l.quantity - l.refunded_qty) * l.unit_cost_cents)),0)::bigint AS "theoreticalCostCents"
    FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id LEFT JOIN core.products p ON p.id = l.product_id
    WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND l.status = 'ACTIVE' AND (p.kind IS NULL OR p.kind IN ('MENU_ITEM', 'BUNDLE')) AND o.closed_at >= ${s} AND o.closed_at < ${e}`),
  usage: (tx, b, s, e) => q(tx.$queryRaw`
    SELECT m.product_id AS "productId", p.name, p.unit,
      COALESCE(-SUM(m.quantity) FILTER (WHERE m.type IN ('sale', 'sale_reversal')),0)::float AS theoretical,
      COALESCE(-SUM(m.quantity) FILTER (WHERE m.type = 'waste'),0)::float AS waste,
      COALESCE(-SUM(m.quantity) FILTER (WHERE NOT (m.type = ANY(${NOT_USAGE}))),0)::float AS shrink,
      COALESCE(MAX(sl.avg_cost_cents), MAX(p.cost_cents), 0)::bigint AS "unitCostCents"
    FROM core.stock_movements m JOIN core.products p ON p.id = m.product_id
    LEFT JOIN core.stock_levels sl ON sl.product_id = m.product_id AND sl.business_id = m.business_id AND sl.variant_key = ''
    WHERE m.business_id = ${b}::uuid AND m.created_at >= ${s} AND m.created_at < ${e} AND p.kind NOT IN ('MENU_ITEM', 'BUNDLE', 'SERVICE')
    GROUP BY m.product_id, p.name, p.unit`),
};
