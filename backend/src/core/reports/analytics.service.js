import { withTenant } from '../../shared/db/transaction.js';
import { dayRange, todayIn } from '../../shared/utils/dates.js';

const SOLD = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const n = (v) => Number(v || 0);
const pctChange = (a, b) => (b ? Math.round(((a - b) / Math.abs(b)) * 1000) / 10 : null);
const ymd = (d) => d.toISOString().slice(0, 10);

/**
 * Advanced analytics (module `advancedReports`): period vs the period before, ABC classes of items by revenue,
 * margin by category and item, slow movers (stock with no sales), and sales by weekday × hour.
 * Revenue is line totals of sold orders (after discounts, before refunds); cost is the unit cost captured at sale.
 */
export const analyticsService = {
  overview: (ctx, { from, to, slowDays = 30 }) => withTenant(ctx, async (tx) => {
    const tz = ctx.timezone || 'UTC';
    const f = from || ymd(new Date(Date.parse(`${todayIn(tz)}T00:00:00Z`) - 29 * 86400000));
    const t = to || todayIn(tz);
    const r = dayRange(f, t, tz);
    const span = r.end.getTime() - r.start.getTime();
    const prev = { start: new Date(r.start.getTime() - span), end: r.start };
    const b = ctx.businessId;

    const totals = async (s, e) => (await tx.$queryRaw`
      SELECT COUNT(*)::int AS bills, COALESCE(SUM(o.total_cents - o.refunded_cents), 0)::bigint AS net, COALESCE(SUM(o.cost_cents), 0)::bigint AS cost,
             COALESCE(SUM(o.total_cents - o.tax_cents), 0)::bigint AS "exTax", COUNT(DISTINCT o.customer_id)::int AS customers
        FROM core.orders o WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${s} AND o.closed_at < ${e}`)[0];
    const [cur, before] = await Promise.all([totals(r.start, r.end), totals(prev.start, prev.end)]);
    const shape = (x) => ({ bills: x.bills, netCents: n(x.net), avgBillCents: x.bills ? Math.round(n(x.net) / x.bills) : 0, grossProfitCents: n(x.exTax) - n(x.cost), marginPct: n(x.exTax) ? Math.round(((n(x.exTax) - n(x.cost)) / n(x.exTax)) * 1000) / 10 : 0, customers: x.customers });
    const now = shape(cur); const was = shape(before);

    const items = (await tx.$queryRaw`
      SELECT l.product_id AS id, MAX(l.name) AS name, MAX(c.name) AS category, SUM(l.quantity)::float AS qty,
             SUM(l.total_cents)::bigint AS revenue, SUM(ROUND(l.unit_cost_cents * l.quantity))::bigint AS cost
        FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id LEFT JOIN core.categories c ON c.id = l.category_id
       WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${r.start} AND o.closed_at < ${r.end} AND l.status = 'ACTIVE' AND l.product_id IS NOT NULL
       GROUP BY l.product_id ORDER BY revenue DESC`).map((x) => ({ id: x.id, name: x.name, category: x.category || 'Uncategorised', qty: Math.round(x.qty * 1000) / 1000, revenueCents: n(x.revenue), costCents: n(x.cost) }));
    const revenue = items.reduce((s, x) => s + x.revenueCents, 0);
    let run = 0;
    const abc = items.map((x) => {
      run += x.revenueCents;
      const cum = revenue ? run / revenue : 0;
      return { ...x, sharePct: revenue ? Math.round((x.revenueCents / revenue) * 1000) / 10 : 0, cumulativePct: Math.round(cum * 1000) / 10, class: cum - x.revenueCents / (revenue || 1) < 0.8 ? 'A' : cum - x.revenueCents / (revenue || 1) < 0.95 ? 'B' : 'C', marginCents: x.revenueCents - x.costCents };
    });
    const classes = ['A', 'B', 'C'].map((k) => { const g = abc.filter((x) => x.class === k); return { class: k, items: g.length, revenueCents: g.reduce((s, x) => s + x.revenueCents, 0) }; });

    const cats = new Map();
    for (const x of items) { const c = cats.get(x.category) || { category: x.category, revenueCents: 0, costCents: 0, items: 0 }; c.revenueCents += x.revenueCents; c.costCents += x.costCents; c.items += 1; cats.set(x.category, c); }
    const margins = [...cats.values()].map((c) => ({ ...c, marginCents: c.revenueCents - c.costCents, marginPct: c.revenueCents ? Math.round(((c.revenueCents - c.costCents) / c.revenueCents) * 1000) / 10 : 0 })).sort((a, z) => z.revenueCents - a.revenueCents);
    const lowMargin = abc.filter((x) => x.revenueCents > 0 && x.costCents > 0).map((x) => ({ ...x, marginPct: Math.round((x.marginCents / x.revenueCents) * 1000) / 10 })).sort((a, z) => a.marginPct - z.marginPct).slice(0, 10);

    const since = new Date(Date.now() - slowDays * 86400000);
    const slow = (await tx.$queryRaw`
      SELECT p.id, p.name, COALESCE(SUM(s.quantity), 0)::float AS qty, COALESCE(MAX(p.cost_cents), 0)::bigint AS cost,
             (SELECT MAX(o.closed_at) FROM core.order_lines l JOIN core.orders o ON o.id = l.order_id WHERE l.product_id = p.id AND o.business_id = p.business_id AND o.status = ANY(${SOLD})) AS "lastSoldAt"
        FROM core.products p LEFT JOIN core.stock_levels s ON s.product_id = p.id AND s.business_id = p.business_id
       WHERE p.business_id = ${b}::uuid AND p.deleted_at IS NULL AND p.is_active AND p.track_stock AND p.kind <> 'INGREDIENT'
       GROUP BY p.id HAVING COALESCE(SUM(s.quantity), 0) > 0`)
      .filter((x) => !x.lastSoldAt || new Date(x.lastSoldAt) < since)
      .map((x) => ({ id: x.id, name: x.name, onHand: Math.round(x.qty * 1000) / 1000, stockValueCents: Math.round(x.qty * n(x.cost)), lastSoldAt: x.lastSoldAt }))
      .sort((a, z) => z.stockValueCents - a.stockValueCents).slice(0, 50);

    const heat = await tx.$queryRaw`
      SELECT EXTRACT(ISODOW FROM o.closed_at AT TIME ZONE ${tz})::int AS dow, EXTRACT(HOUR FROM o.closed_at AT TIME ZONE ${tz})::int AS hour,
             COUNT(*)::int AS bills, SUM(o.total_cents - o.refunded_cents)::bigint AS net
        FROM core.orders o WHERE o.business_id = ${b}::uuid AND o.status = ANY(${SOLD}) AND o.closed_at >= ${r.start} AND o.closed_at < ${r.end}
       GROUP BY 1, 2`;

    return {
      data: {
        range: { from: f, to: t, previousFrom: ymd(new Date(Date.parse(`${f}T00:00:00Z`) - span)), previousTo: ymd(new Date(Date.parse(`${f}T00:00:00Z`) - 86400000)), timezone: tz },
        compare: { current: now, previous: was, change: Object.fromEntries(['netCents', 'bills', 'avgBillCents', 'grossProfitCents', 'customers'].map((k) => [k, pctChange(now[k], was[k])])) },
        abc: { classes, items: abc.slice(0, 100) },
        margins, lowMargin, slowMovers: { days: slowDays, items: slow, stockValueCents: slow.reduce((s, x) => s + x.stockValueCents, 0) },
        heatmap: heat.map((h) => ({ dow: h.dow, hour: h.hour, bills: h.bills, netCents: n(h.net) })),
      },
    };
  }),
};
