import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/errors/index.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { writeAudit } from '../../../core/audit/audit.service.js';

const LITRES_PER_US_GALLON = 3.785411784;
const SOLD = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const round = (n, dp = 3) => Math.round(n * 10 ** dp) / 10 ** dp;

/**
 * Monthly excise worksheet. Each product carries attributes { exciseClass: beer|wine|spirits|cider, volumeMl, abv }.
 * Net units = sold − refunded. Volume in litres and US gallons; spirits also in proof gallons
 * (gallons × ABV × 2 / 100). Products without attributes are listed as "unclassified" so nothing is silently dropped.
 * This is a worksheet to prepare a return — not a filing with any authority.
 */
async function compute(tx, ctx, period) {
  const [y, m] = period.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const { start, end } = dayRange(`${period}-01`, `${period}-${String(last).padStart(2, '0')}`, ctx.timezone || 'UTC');
  const lines = await tx.orderLine.findMany({ where: { businessId: ctx.businessId, status: 'ACTIVE', productId: { not: null }, order: { status: { in: SOLD }, soldAt: { gte: start, lt: end } } }, select: { productId: true, quantity: true, refundedQty: true, netCents: true } });
  const products = new Map((await tx.product.findMany({ where: { businessId: ctx.businessId, id: { in: [...new Set(lines.map((l) => l.productId))] } }, select: { id: true, name: true, sku: true, attributes: true } })).map((p) => [p.id, p]));
  const byClass = {};
  const unclassified = new Map();
  for (const l of lines) {
    const p = products.get(l.productId);
    const units = Number(l.quantity) - Number(l.refundedQty);
    if (!p || units <= 0) continue;
    const a = p.attributes || {};
    const ml = Number(a.volumeMl); const abv = Number(a.abv);
    if (!a.exciseClass || !(ml > 0) || !(abv >= 0)) {
      const u = unclassified.get(p.id) || { productId: p.id, name: p.name, sku: p.sku, units: 0 };
      u.units += units; unclassified.set(p.id, u);
      continue;
    }
    const litres = (units * ml) / 1000;
    const c = byClass[a.exciseClass] || (byClass[a.exciseClass] = { exciseClass: a.exciseClass, units: 0, litres: 0, gallons: 0, proofGallons: 0, absoluteAlcoholLitres: 0, netSalesCents: 0 });
    c.units += units; c.litres += litres; c.gallons += litres / LITRES_PER_US_GALLON;
    c.proofGallons += (litres / LITRES_PER_US_GALLON) * (abv * 2) / 100; c.absoluteAlcoholLitres += (litres * abv) / 100;
    c.netSalesCents += Math.round(Number(l.netCents) * (units / Number(l.quantity)));
  }
  const classes = Object.values(byClass).map((c) => ({ ...c, units: round(c.units), litres: round(c.litres), gallons: round(c.gallons), proofGallons: round(c.proofGallons), absoluteAlcoholLitres: round(c.absoluteAlcoholLitres) }));
  return { period, from: start.toISOString(), to: end.toISOString(), classes, unclassified: [...unclassified.values()], note: 'Worksheet only. Check against your state and federal return instructions before filing.' };
}

export const exciseService = {
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.liquorExciseReport.findMany({ where: { businessId: ctx.businessId }, orderBy: { period: 'desc' }, take: 60 }) })),
  preview: (ctx, { period }) => withTenant(ctx, async (tx) => ({ data: await compute(tx, ctx, period) })),
  /** Saves (or refreshes) the draft for the period. Filed reports are frozen. */
  generate: (ctx, { period, state }) => withTenant(ctx, async (tx) => {
    const existing = await tx.liquorExciseReport.findFirst({ where: { businessId: ctx.businessId, period } });
    if (existing?.status === 'filed') throw new ConflictError('This period is already filed and cannot be regenerated.', 'EXCISE_FILED');
    const totals = await compute(tx, ctx, period);
    const data = { totals, state: state ?? existing?.state ?? null, generatedAt: new Date() };
    const out = existing ? await tx.liquorExciseReport.update({ where: { id: existing.id }, data }) : await tx.liquorExciseReport.create({ data: { ...data, period, accountId: ctx.accountId, businessId: ctx.businessId } });
    return { data: out };
  }),
  markFiled: (ctx, id) => withTenant(ctx, async (tx) => {
    const r = await tx.liquorExciseReport.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!r) throw new NotFoundError('Excise report');
    if (r.status === 'filed') throw new BusinessRuleError('Already marked as filed.', 'EXCISE_FILED');
    const out = await tx.liquorExciseReport.update({ where: { id }, data: { status: 'filed' } });
    await writeAudit(tx, ctx, 'liquor.excise.filed', { entity: 'liquor_excise_report', entityId: id, after: { period: r.period } });
    return { data: out };
  }),
};
