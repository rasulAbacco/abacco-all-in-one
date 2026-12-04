import { withTenant } from '../../../shared/db/transaction.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { getFoodSettings } from '../settings/settings.service.js';
import { restaurantReportsRepository as repo } from './restaurantReports.repository.js';

const pct = (a, b) => (b ? Math.round((a / b) * 10000) / 100 : null);
const inPart = (h, p) => (p.startHour <= p.endHour ? h >= p.startHour && h < p.endHour : h >= p.startHour || h < p.endHour);

/** Kasavana & Smith menu engineering: popularity vs the 70% rule, contribution margin vs the weighted average. */
export function classifyMenu(items) {
  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const totalCm = items.reduce((s, i) => s + (i.revenueCents - i.costCents), 0);
  const popularityThreshold = items.length ? (totalQty / items.length) * 0.7 : 0;
  const avgCm = totalQty ? totalCm / totalQty : 0;
  return {
    popularityThreshold: Math.round(popularityThreshold * 100) / 100, avgContributionCents: Math.round(avgCm),
    items: items.map((i) => {
      const cm = i.quantity ? (i.revenueCents - i.costCents) / i.quantity : 0;
      const popular = i.quantity >= popularityThreshold; const profitable = cm >= avgCm;
      const klass = popular && profitable ? 'STAR' : popular ? 'PLOWHORSE' : profitable ? 'PUZZLE' : 'DOG';
      return { ...i, contributionCents: Math.round(cm), totalContributionCents: i.revenueCents - i.costCents, menuMixPercent: pct(i.quantity, totalQty), foodCostPercent: pct(i.costCents, i.revenueCents), class: klass };
    }).sort((a, b) => b.totalContributionCents - a.totalContributionCents),
  };
}

export const restaurantReportsService = {
  /** Restaurant summary: covers, dayparts, hourly sales, table turnover, kitchen times, voids & comps, labour vs sales. */
  summary: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const tz = ctx.timezone || 'UTC'; const b = ctx.businessId;
    const settings = await getFoodSettings(tx, ctx);
    const [totals] = await repo.totals(tx, b, start, end);
    const hours = await repo.byHour(tx, b, start, end, tz);
    const dayparts = settings.dayparts.map((p) => {
      const rows = hours.filter((h) => inPart(h.hour, p));
      const sales = rows.reduce((s, r) => s + r.netSalesCents, 0); const covers = rows.reduce((s, r) => s + r.covers, 0);
      return { key: p.key, label: p.label, startHour: p.startHour, endHour: p.endHour, orders: rows.reduce((s, r) => s + r.orders, 0), covers, netSalesCents: sales, avgPerCoverCents: covers ? Math.round(sales / covers) : null };
    });
    const turns = await repo.tableTurns(tx, b, start, end);
    const kitchen = await repo.kitchenTimes(tx, b, start, end);
    const voidLines = await repo.voidedLines(tx, b, start, end);
    const [voidOrders] = await repo.voidedOrders(tx, b, start, end);
    const comps = await repo.comps(tx, b, start, end);
    const labour = await repo.labourByDay(tx, b, start, end, tz);
    const sales = await repo.salesByDay(tx, b, start, end, tz);
    const days = [...new Set([...sales.map((d) => d.day), ...labour.map((d) => d.day)])].sort();
    const labourDays = days.map((day) => {
      const s = sales.find((x) => x.day === day); const l = labour.find((x) => x.day === day);
      const net = s?.netSalesCents || 0; const cost = l?.labourCents || 0;
      return { day, netSalesCents: net, covers: s?.covers || 0, labourHours: Math.round((l?.hours || 0) * 100) / 100, labourCents: cost, labourPercent: pct(cost, net), salesPerLabourHourCents: l?.hours ? Math.round(net / l.hours) : null };
    });
    const labourCents = labourDays.reduce((s, d) => s + d.labourCents, 0);
    const turnsWithSales = turns.filter((t) => t.turns > 0);
    return {
      data: {
        from: from || null, to: to || from || null,
        totals: { ...totals, avgPerCoverCents: totals.covers ? Math.round(totals.dineInSalesCents / totals.covers) : null, avgCheckCents: totals.orders ? Math.round(totals.netSalesCents / totals.orders) : null, labourCents, labourPercent: pct(labourCents, totals.netSalesCents) },
        dayparts, byHour: hours, byOrderType: await repo.byOrderType(tx, b, start, end),
        tables: { rows: turns, avgTurns: turns.length ? Math.round((turns.reduce((s, t) => s + t.turns, 0) / turns.length) * 100) / 100 : 0, avgMinutes: turnsWithSales.length ? Math.round(turnsWithSales.reduce((s, t) => s + t.avgMinutes, 0) / turnsWithSales.length) : null },
        kitchen: kitchen.map((k) => ({ ...k, avgMinutes: Math.round(k.avgSeconds / 6) / 10, p90Minutes: Math.round(k.p90Seconds / 6) / 10, latePercent: pct(k.late, k.tickets) })),
        voids: { lines: voidLines, lineCount: voidLines.reduce((s, r) => s + r.count, 0), lineValueCents: voidLines.reduce((s, r) => s + r.valueCents, 0), orders: voidOrders },
        comps: { reasons: comps, count: comps.reduce((s, r) => s + r.count, 0), valueCents: comps.reduce((s, r) => s + r.valueCents, 0) },
        labour: labourDays,
      },
    };
  }),
  menuEngineering: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    return { data: classifyMenu(await repo.menuItems(tx, ctx.businessId, start, end)) };
  }),
  /** Food cost: theoretical (recipe cost of what was sold) vs actual usage (sales + waste + count/adjustment shrink). */
  foodCost: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const [sales] = await repo.foodSales(tx, ctx.businessId, start, end);
    const rows = (await repo.usage(tx, ctx.businessId, start, end)).map((r) => {
      const actual = Math.round((r.theoretical + r.waste + r.shrink) * 1000) / 1000;
      const variance = Math.round((actual - r.theoretical) * 1000) / 1000;
      return { ...r, actual, variance, varianceCents: Math.round(variance * r.unitCostCents), theoreticalCents: Math.round(r.theoretical * r.unitCostCents), actualCents: Math.round(actual * r.unitCostCents) };
    }).filter((r) => r.theoretical || r.actual).sort((a, b) => b.varianceCents - a.varianceCents);
    const actualCost = rows.reduce((s, r) => s + r.actualCents, 0); const theoreticalUsage = rows.reduce((s, r) => s + r.theoreticalCents, 0);
    return {
      data: {
        salesCents: sales.salesCents, theoreticalCostCents: sales.theoreticalCostCents, theoreticalPercent: pct(sales.theoreticalCostCents, sales.salesCents),
        ingredientTheoreticalCents: theoreticalUsage, actualCostCents: actualCost, actualPercent: pct(actualCost, sales.salesCents), varianceCents: actualCost - theoreticalUsage, ingredients: rows,
      },
    };
  }),
};
