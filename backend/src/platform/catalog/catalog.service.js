import { withSystem } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { MODULES } from '../../shared/config/modules.js';
import { BUSINESS_TYPES, ENGINES } from '../../shared/config/businessTypes.js';
import { invalidateTenantContext } from '../../core/businesses/tenantContext.service.js';
import { platformAudit } from '../shared/platformAudit.js';

/** Platforms (the 14 business types), engines, modules catalogue and plans. */
export const platformCatalogService = {
  platforms: () => withSystem(async (tx) => {
    const rows = await tx.platformDefinition.findMany({ orderBy: { key: 'asc' } });
    const counts = await tx.business.groupBy({ by: ['type'], where: { deletedAt: null }, _count: true });
    return { data: rows.map((r) => ({ ...r, definition: BUSINESS_TYPES[r.key] ? { name: BUSINESS_TYPES[r.key].name, engine: BUSINESS_TYPES[r.key].engine, modules: BUSINESS_TYPES[r.key].modules, launch: BUSINESS_TYPES[r.key].launch } : null, businesses: counts.find((c) => c.type === r.key)?._count || 0 })) };
  }),
  updatePlatform: (req, key, input) => withSystem(async (tx) => {
    const p = await tx.platformDefinition.findUnique({ where: { key } });
    if (!p) throw new NotFoundError('Platform');
    const out = await tx.platformDefinition.update({ where: { key }, data: input });
    await platformAudit(tx, req, 'platform.updated', { targetType: 'platform', targetId: key, details: { before: { isEnabled: p.isEnabled, isAvailable: p.isAvailable }, after: input } });
    invalidateTenantContext();
    return { data: out };
  }),
  engines: () => withSystem(async (tx) => ({ data: (await tx.engineConfig.findMany({ orderBy: { key: 'asc' } })).map((e) => ({ ...e, definition: ENGINES[e.key] || null })) })),
  updateEngine: (req, key, input) => withSystem(async (tx) => {
    if (!(await tx.engineConfig.findUnique({ where: { key } }))) throw new NotFoundError('Engine');
    const out = await tx.engineConfig.update({ where: { key }, data: input });
    await platformAudit(tx, req, 'engine.updated', { targetType: 'engine', targetId: key, details: input });
    invalidateTenantContext();
    return { data: out };
  }),
  modules: () => ({ data: Object.entries(MODULES).map(([key, m]) => ({ key, ...m })) }),

  plans: ({ includeArchived }) => withSystem(async (tx) => {
    const plans = await tx.plan.findMany({ where: includeArchived ? {} : { isArchived: false }, orderBy: { sortOrder: 'asc' } });
    const counts = await tx.subscription.groupBy({ by: ['planId'], where: { status: { in: ['TRIAL', 'ACTIVE', 'GRACE', 'LIMITED'] } }, _count: true });
    return { data: plans.map((p) => ({ ...p, activeSubscriptions: counts.find((c) => c.planId === p.id)?._count || 0 })) };
  }),
  createPlan: (req, input) => withSystem(async (tx) => {
    if (await tx.plan.findUnique({ where: { key: input.key } })) throw new BusinessRuleError('A plan with this key exists.', 'PLAN_EXISTS');
    const bad = input.modules.filter((m) => m !== '*' && !MODULES[m]);
    if (bad.length) throw new BusinessRuleError(`Unknown modules: ${bad.join(', ')}`, 'UNKNOWN_MODULE');
    const p = await tx.plan.create({ data: input });
    await platformAudit(tx, req, 'plan.created', { targetType: 'plan', targetId: p.id, details: { key: p.key } });
    return { data: p };
  }),
  /** Plan edits bump the version; existing subscriptions keep their price until renewed (priceCents on subscription). */
  updatePlan: (req, id, input) => withSystem(async (tx) => {
    const p = await tx.plan.findUnique({ where: { id } });
    if (!p) throw new NotFoundError('Plan');
    const bad = (input.modules || []).filter((m) => m !== '*' && !MODULES[m]);
    if (bad.length) throw new BusinessRuleError(`Unknown modules: ${bad.join(', ')}`, 'UNKNOWN_MODULE');
    const out = await tx.plan.update({ where: { id }, data: { ...input, version: { increment: 1 } } });
    await platformAudit(tx, req, input.isArchived ? 'plan.archived' : 'plan.updated', { targetType: 'plan', targetId: id, details: { before: { monthlyPriceCents: p.monthlyPriceCents, modules: p.modules }, after: input } });
    invalidateTenantContext();
    return { data: out };
  }),
};
