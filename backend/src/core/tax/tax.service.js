import { withTenant } from '../../shared/db/transaction.js';
import { NotFoundError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';
import { invalidateTenantContext } from '../businesses/tenantContext.service.js';
import { taxRepository as repo } from './tax.repository.js';

const shapeGroup = (g) => ({ id: g.id, name: g.name, isDefault: g.isDefault, isActive: g.isActive, rates: g.rates.map((r) => ({ id: r.rate.id, code: r.rate.code, name: r.rate.name, rate: r.rate.rate, isActive: r.rate.isActive })) });

/**
 * Public API used by orders: resolves the tax rates for each product (product group → category group → default).
 * Returns Map<productId, [{code,name,rate}]>.
 */
export async function resolveTaxRates(tx, ctx, products) {
  const groups = await repo.groups(tx, ctx);
  const byId = new Map(groups.map((g) => [g.id, g]));
  const fallback = byId.get(ctx.settings?.defaultTaxGroupId) || groups.find((g) => g.isDefault);
  const result = new Map();
  for (const p of products) {
    const g = byId.get(p.taxGroupId) || byId.get(p.category?.taxGroupId) || fallback;
    result.set(p.id, g && g.isActive ? g.rates.filter((r) => r.rate.isActive).map((r) => ({ code: r.rate.code, name: r.rate.name, rate: Number(r.rate.rate) })) : []);
  }
  return result;
}

export const taxService = {
  overview: (ctx) => withTenant(ctx, async (tx) => ({ data: { rates: await repo.rates(tx, ctx), groups: (await repo.groups(tx, ctx)).map(shapeGroup) } })),
  createRate: (ctx, input) => withTenant(ctx, async (tx) => {
    const rate = await repo.createRate(tx, ctx, input);
    await writeAudit(tx, ctx, 'tax.rate.created', { entity: 'tax_rate', entityId: rate.id, after: input });
    return { data: rate };
  }),
  updateRate: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const rate = await repo.updateRate(tx, ctx, id, input);
    await writeAudit(tx, ctx, 'tax.rate.updated', { entity: 'tax_rate', entityId: id, after: input });
    return { data: rate };
  }),
  createGroup: (ctx, { rateIds, ...input }) => withTenant(ctx, async (tx) => {
    if (input.isDefault) await repo.clearDefault(tx, ctx);
    const g = await repo.createGroup(tx, ctx, input);
    await repo.setGroupRates(tx, ctx, g.id, rateIds);
    await writeAudit(tx, ctx, 'tax.group.created', { entity: 'tax_group', entityId: g.id, after: { ...input, rateIds } });
    return { data: shapeGroup(await repo.group(tx, ctx, g.id)) };
  }),
  updateGroup: (ctx, id, { rateIds, ...input }) => withTenant(ctx, async (tx) => {
    if (!(await repo.group(tx, ctx, id))) throw new NotFoundError('Tax group');
    if (input.isDefault) await repo.clearDefault(tx, ctx);
    if (Object.keys(input).length) await repo.updateGroup(tx, ctx, id, input);
    if (rateIds) await repo.setGroupRates(tx, ctx, id, rateIds);
    await writeAudit(tx, ctx, 'tax.group.updated', { entity: 'tax_group', entityId: id, after: { ...input, rateIds } });
    invalidateTenantContext();
    return { data: shapeGroup(await repo.group(tx, ctx, id)) };
  }),
};
