import { withTenant } from '../../shared/db/transaction.js';
import { NotFoundError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';
import { emitEvent } from '../../shared/events/outbox.js';
import { orderRecords } from '../orders/orders.service.js';
import { catalogTaxGroups } from '../catalog/catalog.service.js';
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
  // The group marked default in Settings → Tax wins; the business setting is the fallback for older data.
  const fallback = groups.find((g) => g.isDefault) || byId.get(ctx.settings?.defaultTaxGroupId);
  const result = new Map();
  for (const p of products) {
    const g = byId.get(p.taxGroupId) || byId.get(p.category?.taxGroupId) || fallback;
    result.set(p.id, g && g.isActive ? g.rates.filter((r) => r.rate.isActive).map((r) => ({ code: r.rate.code, name: r.rate.name, rate: Number(r.rate.rate) })) : []);
  }
  return result;
}

/** After any tax change: open unpaid bills are re-priced and every POS reloads its rates (tax.updated event). */
async function taxChanged(tx, ctx) {
  const repriced = await orderRecords.repriceOpen(tx, ctx);
  await emitEvent(tx, ctx, 'tax.updated', { repriced });
  invalidateTenantContext();
}

export const taxService = {
  overview: (ctx) => withTenant(ctx, async (tx) => {
    const usage = await catalogTaxGroups.usage(tx, ctx);
    const groups = (await repo.groups(tx, ctx)).map((g) => ({ ...shapeGroup(g), usage: usage.get(g.id) || { products: 0, categories: 0 } }));
    return { data: { rates: await repo.rates(tx, ctx), groups } };
  }),
  /** addToDefault: a new rate joins the default group, so it is charged on every item that has no group of its own. */
  createRate: (ctx, { addToDefault, ...input }) => withTenant(ctx, async (tx) => {
    const rate = await repo.createRate(tx, ctx, input);
    if (addToDefault) {
      const groups = await repo.groups(tx, ctx);
      const def = groups.find((g) => g.isDefault) || groups.find((g) => g.id === ctx.settings?.defaultTaxGroupId);
      if (def) await repo.setGroupRates(tx, ctx, def.id, [...def.rates.map((r) => r.rate.id), rate.id]);
    }
    await writeAudit(tx, ctx, 'tax.rate.created', { entity: 'tax_rate', entityId: rate.id, after: { ...input, addToDefault: !!addToDefault } });
    await taxChanged(tx, ctx);
    return { data: rate };
  }),
  updateRate: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const rate = await repo.updateRate(tx, ctx, id, input);
    await writeAudit(tx, ctx, 'tax.rate.updated', { entity: 'tax_rate', entityId: id, after: input });
    await taxChanged(tx, ctx);
    return { data: rate };
  }),
  /** Items / categories on this group follow the default group instead (e.g. starter-menu slabs). */
  releaseGroup: (ctx, id) => withTenant(ctx, async (tx) => {
    if (!(await repo.group(tx, ctx, id))) throw new NotFoundError('Tax group');
    const moved = await catalogTaxGroups.release(tx, ctx, id);
    await writeAudit(tx, ctx, 'tax.group.released', { entity: 'tax_group', entityId: id, after: moved });
    await taxChanged(tx, ctx);
    return { data: moved };
  }),
  createGroup: (ctx, { rateIds, ...input }) => withTenant(ctx, async (tx) => {
    if (input.isDefault) await repo.clearDefault(tx, ctx);
    const g = await repo.createGroup(tx, ctx, input);
    await repo.setGroupRates(tx, ctx, g.id, rateIds);
    await writeAudit(tx, ctx, 'tax.group.created', { entity: 'tax_group', entityId: g.id, after: { ...input, rateIds } });
    await taxChanged(tx, ctx);
    return { data: shapeGroup(await repo.group(tx, ctx, g.id)) };
  }),
  updateGroup: (ctx, id, { rateIds, ...input }) => withTenant(ctx, async (tx) => {
    if (!(await repo.group(tx, ctx, id))) throw new NotFoundError('Tax group');
    if (input.isDefault) await repo.clearDefault(tx, ctx);
    if (Object.keys(input).length) await repo.updateGroup(tx, ctx, id, input);
    if (rateIds) await repo.setGroupRates(tx, ctx, id, rateIds);
    await writeAudit(tx, ctx, 'tax.group.updated', { entity: 'tax_group', entityId: id, after: { ...input, rateIds } });
    await taxChanged(tx, ctx);
    return { data: shapeGroup(await repo.group(tx, ctx, id)) };
  }),
};
