import { withTenant } from '../../shared/db/transaction.js';
import { dayRange, todayIn } from '../../shared/utils/dates.js';
import { can } from '../../shared/middleware/authorize.js';
import { dashboardQueries as repo, salesSummary } from '../reports/reports.service.js';

const widgets = [];
/** Engines add dashboard widgets (e.g. table occupancy, KDS queue) without core importing them. */
export function registerDashboardWidget(engine, key, fn) { widgets.push({ engine, key, fn }); }

export const dashboardService = {
  get: (ctx) => withTenant(ctx, async (tx) => {
    const tz = ctx.timezone || 'UTC';
    const today = todayIn(tz);
    const r = { ...dayRange(today, today, tz), tz, from: today, to: today };
    const weekFrom = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
    const week = { ...dayRange(weekFrom, today, tz), tz, from: weekFrom, to: today };
    const b = ctx.businessId;
    const canSales = can(ctx, 'reports.sales.view');
    const out = {
      business: { name: ctx.businessName, type: ctx.businessType, engine: ctx.engine, plan: ctx.plan },
      today: canSales ? await salesSummary(tx, ctx, r, { groupBy: 'hour', limit: 5 }) : null,
      last7Days: canSales ? await repo.series(tx, b, week.start, week.end, 'day', tz) : null,
      openOrders: (await repo.openOrders(tx, b))[0],
      lowStock: ctx.modules.includes('inventory') ? (await repo.lowStockCount(tx, b))[0].count : null,
      pendingExpenses: can(ctx, 'expenses.expense.approve') ? (await repo.pendingExpenses(tx, b))[0].count : null,
      receivables: ctx.modules.includes('houseAccounts') && canSales ? (await repo.receivables(tx, b))[0] : null,
      openRegisters: await tx.cashSession.count({ where: { businessId: b, status: 'open' } }),
      widgets: {},
    };
    for (const w of widgets) if (!w.engine || w.engine === ctx.engine) out.widgets[w.key] = await w.fn(tx, ctx);
    return { data: out };
  }),
};
