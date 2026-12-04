import { withTenant } from '../../../shared/db/transaction.js';
import { dayRange, todayIn } from '../../../shared/utils/dates.js';
import { salesSummary } from '../../../core/reports/reports.service.js';

/** End-of-day (Z) report for a store day: sales, departments, tenders, returns, voids, registers and over/short. */
export const retailReportsService = {
  daily: (ctx, { date }) => withTenant(ctx, async (tx) => {
    const tz = ctx.timezone || 'UTC';
    const day = date || todayIn(tz);
    const r = { ...dayRange(day, day, tz), tz, from: day, to: day };
    const summary = await salesSummary(tx, ctx, r, { groupBy: 'hour', limit: 20 });
    const sessions = await tx.cashSession.findMany({ where: { businessId: ctx.businessId, openedAt: { lt: r.end }, OR: [{ closedAt: null }, { closedAt: { gte: r.start } }] }, include: { register: { select: { name: true } } } });
    const held = await tx.order.count({ where: { businessId: ctx.businessId, status: 'HELD' } });
    return {
      data: {
        date: day, ...summary,
        registers: sessions.map((s) => ({ register: s.register.name, number: s.number, status: s.status, openingFloatCents: s.openingFloatCents, expectedCashCents: s.expectedCashCents, countedCashCents: s.countedCashCents, overShortCents: s.overShortCents })),
        overShortCents: sessions.reduce((t, s) => t + (s.overShortCents || 0), 0), heldBills: held,
      },
    };
  }),

  /**
   * Lanes: per register (lane) and per cashier — bills, items, ring time and items per minute (IPM), the usual
   * front-end productivity measure. Ring time is from the bill's first item to payment, capped at 20 minutes so a
   * parked bill does not distort it; weighed items count as one item. Counter sales only.
   */
  lanes: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const tz = ctx.timezone || 'UTC';
    const f = from || todayIn(tz); const t = to || f;
    const r = dayRange(f, t, tz);
    const rows = await tx.$queryRaw`
      WITH o AS (
        SELECT o.id, COALESCE(o.register_id, (SELECT cs.register_id FROM core.cash_sessions cs WHERE cs.id = o.cash_session_id)) AS register_id, o.created_by_id, o.total_cents - o.refunded_cents AS net,
               LEAST(EXTRACT(EPOCH FROM (o.closed_at - COALESCE((SELECT MIN(l.created_at) FROM core.order_lines l WHERE l.order_id = o.id), o.created_at))), 1200) AS secs,
               (SELECT COALESCE(SUM(CASE WHEN l.sold_by_weight THEN 1 ELSE l.quantity END), 0) FROM core.order_lines l WHERE l.order_id = o.id AND l.status = 'ACTIVE') AS items
        FROM core.orders o
        WHERE o.business_id = ${ctx.businessId}::uuid AND o.closed_at >= ${r.start} AND o.closed_at < ${r.end}
          AND o.status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED') AND o.order_type = 'COUNTER' AND COALESCE(o.channel, 'pos') = 'pos'
      )
      SELECT 'lane' AS kind, COALESCE(rg.name, 'No register') AS name, COUNT(*)::int AS bills, SUM(o.items)::float AS items, SUM(GREATEST(o.secs, 1))::float AS secs, SUM(o.net)::bigint AS "netCents"
        FROM o LEFT JOIN core.registers rg ON rg.id = o.register_id GROUP BY rg.name
      UNION ALL
      SELECT 'cashier', COALESCE(u.name, 'Unknown'), COUNT(*)::int, SUM(o.items)::float, SUM(GREATEST(o.secs, 1))::float, SUM(o.net)::bigint
        FROM o LEFT JOIN core.users u ON u.id = o.created_by_id GROUP BY u.name`;
    const shape = (x) => ({ name: x.name, bills: x.bills, items: Math.round(x.items * 1000) / 1000, ringMinutes: Math.round((x.secs / 60) * 10) / 10, itemsPerMinute: x.secs > 0 ? Math.round((x.items / (x.secs / 60)) * 10) / 10 : 0, itemsPerBill: x.bills ? Math.round((x.items / x.bills) * 10) / 10 : 0, avgBillCents: x.bills ? Math.round(Number(x.netCents) / x.bills) : 0, netCents: Number(x.netCents) });
    const lanes = rows.filter((x) => x.kind === 'lane').map(shape).sort((a, b) => b.bills - a.bills);
    const cashiers = rows.filter((x) => x.kind === 'cashier').map(shape).sort((a, b) => b.itemsPerMinute - a.itemsPerMinute);
    const all = rows.filter((x) => x.kind === 'lane').reduce((a, x) => ({ bills: a.bills + x.bills, items: a.items + x.items, secs: a.secs + x.secs }), { bills: 0, items: 0, secs: 0 });
    return { data: { from: f, to: t, lanes, cashiers, totals: { bills: all.bills, items: Math.round(all.items * 1000) / 1000, itemsPerMinute: all.secs > 0 ? Math.round((all.items / (all.secs / 60)) * 10) / 10 : 0 } }, rows: cashiers, columns: ['name', 'bills', 'items', 'ringMinutes', 'itemsPerMinute', 'itemsPerBill', 'avgBillCents', 'netCents'] };
  }),
};
