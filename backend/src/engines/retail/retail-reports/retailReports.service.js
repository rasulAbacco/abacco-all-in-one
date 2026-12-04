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
};
