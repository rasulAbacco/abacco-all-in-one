import { withTenant } from '../../shared/db/transaction.js';
import { dayRange, todayIn } from '../../shared/utils/dates.js';
import { reportsRepository as repo } from './reports.repository.js';

const ymd = (d) => d.toISOString().slice(0, 10);
function range(ctx, { from, to }) {
  const tz = ctx.timezone || 'UTC';
  const { start, end } = dayRange(from, to, tz);
  return { start, end, tz, from: from || todayIn(tz), to: to || from || todayIn(tz) };
}

export async function salesSummary(tx, ctx, r, { groupBy = 'day', limit = 10 } = {}) {
  const b = ctx.businessId;
  const [totals] = await repo.salesTotals(tx, b, r.start, r.end);
  const [voids] = await repo.voids(tx, b, r.start, r.end);
  const net = totals.totalCents - totals.refundedCents;
  const [basket] = await repo.basket(tx, b, r.start, r.end);
  return {
    range: { from: r.from, to: r.to, timezone: r.tz },
    totals: { ...totals, netCents: net, averageTicketCents: totals.orders ? Math.round(totals.totalCents / totals.orders) : 0, voids: voids.count, grossProfitCents: totals.totalCents - totals.taxCents - totals.costCents },
    basket: { unitsPerBill: basket.orders ? Math.round((basket.units / basket.orders) * 10) / 10 : 0, linesPerBill: basket.orders ? Math.round((basket.lines / basket.orders) * 10) / 10 : 0 },
    byHour: await repo.byHour(tx, b, r.start, r.end, r.tz),
    series: await repo.series(tx, b, r.start, r.end, groupBy, r.tz),
    byPayment: await repo.byPayment(tx, b, r.start, r.end),
    byOrderType: await repo.byOrderType(tx, b, r.start, r.end),
    byCategory: await repo.byCategory(tx, b, r.start, r.end),
    topProducts: await repo.topProducts(tx, b, r.start, r.end, limit),
    refunds: await repo.refunds(tx, b, r.start, r.end),
  };
}

/** Figures the dashboard shows, exposed as a service API so the dashboard never imports this repository. */
export const dashboardQueries = {
  series: (tx, b, start, end, unit, tz) => repo.series(tx, b, start, end, unit, tz),
  openOrders: (tx, b) => repo.openOrders(tx, b),
  lowStockCount: (tx, b) => repo.lowStockCount(tx, b),
  pendingExpenses: (tx, b) => repo.pendingExpenses(tx, b),
  receivables: (tx, b) => repo.receivables(tx, b),
};

export const reportsService = {
  sales: (ctx, q) => withTenant(ctx, async (tx) => ({ data: await salesSummary(tx, ctx, range(ctx, q), q) })),
  products: (ctx, q) => withTenant(ctx, async (tx) => {
    const r = range(ctx, q);
    const rows = (await repo.topProducts(tx, ctx.businessId, r.start, r.end, q.limit)).map((p) => ({ ...p, profitCents: p.netCents - p.costCents, marginPercent: p.netCents ? Math.round(((p.netCents - p.costCents) / p.netCents) * 10000) / 100 : 0 }));
    return { data: rows, columns: ['name', 'quantity', 'netCents', 'costCents', 'profitCents', 'marginPercent'] };
  }),
  staff: (ctx, q) => withTenant(ctx, async (tx) => {
    const r = range(ctx, q);
    return { data: await repo.byServer(tx, ctx.businessId, r.start, r.end), columns: ['name', 'orders', 'netCents', 'tipsCents'] };
  }),
  tax: (ctx, q) => withTenant(ctx, async (tx) => {
    const r = range(ctx, q);
    const rows = await repo.taxBreakdown(tx, ctx.businessId, r.start, r.end);
    const refunds = await repo.refunds(tx, ctx.businessId, r.start, r.end);
    return { data: { collected: rows, refundedTaxCents: refunds.reduce((s, x) => s + x.taxCents, 0), netTaxCents: rows.reduce((s, x) => s + x.taxCents, 0) - refunds.reduce((s, x) => s + x.taxCents, 0) }, rows, columns: ['code', 'name', 'rate', 'taxableCents', 'taxCents'] };
  }),
  inventory: (ctx, q) => withTenant(ctx, async (tx) => {
    const r = range(ctx, q);
    const valuation = await repo.stockValuation(tx, ctx.businessId);
    const deadSince = new Date(Date.now() - 30 * 86400000);
    const until = new Date(Date.now() + 14 * 86400000);
    return {
      data: {
        totals: { products: valuation.length, valueCents: valuation.reduce((s, v) => s + v.valueCents, 0), retailValueCents: valuation.reduce((s, v) => s + v.retailValueCents, 0), lowStock: valuation.filter((v) => v.lowStockThreshold > 0 && v.quantity <= v.lowStockThreshold).length, outOfStock: valuation.filter((v) => v.quantity <= 0).length },
        valuation, movements: await repo.movementSummary(tx, ctx.businessId, r.start, r.end), deadStock: await repo.deadStock(tx, ctx.businessId, deadSince), expiringSoon: await repo.expiring(tx, ctx.businessId, until),
      },
      rows: valuation, columns: ['name', 'sku', 'category', 'quantity', 'avgCostCents', 'valueCents', 'retailValueCents'],
    };
  }),
  /** Profit & loss: net sales − COGS − waste − approved expenses (cash basis on closed bills). */
  profitLoss: (ctx, q) => withTenant(ctx, async (tx) => {
    const r = range(ctx, q);
    const b = ctx.businessId;
    const [t] = await repo.salesTotals(tx, b, r.start, r.end);
    const refunds = await repo.refunds(tx, b, r.start, r.end);
    const [{ costCents: refundedCost }] = await repo.refundedCost(tx, b, r.start, r.end);
    const [{ costCents: wasteCost }] = await repo.waste(tx, b, r.start, r.end);
    const expenses = await repo.expenses(tx, b, ymd(new Date(`${r.from}T00:00:00Z`)), ymd(new Date(new Date(`${r.to}T00:00:00Z`).getTime() + 86400000)));
    const refundNet = refunds.reduce((s, x) => s + x.amountCents - x.taxCents, 0);
    const revenue = t.totalCents - t.taxCents - refundNet;
    const cogs = t.costCents - refundedCost;
    const grossProfit = revenue - cogs - wasteCost;
    const expenseTotal = expenses.reduce((s, x) => s + x.amountCents, 0);
    return { data: { range: { from: r.from, to: r.to }, revenueCents: revenue, cogsCents: cogs, wasteCents: wasteCost, grossProfitCents: grossProfit, grossMarginPercent: revenue ? Math.round((grossProfit / revenue) * 10000) / 100 : 0, expenses, expensesCents: expenseTotal, netProfitCents: grossProfit - expenseTotal, taxCollectedCents: t.taxCents, tipsCents: t.tipsCents } };
  }),
};
