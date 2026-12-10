import { mainDb } from '../../shared/db/mainClient.js';
import { withSystem, withTenant } from '../../shared/db/transaction.js';
import { createHash } from 'node:crypto';
import { env } from '../../shared/config/env.js';
import { BUSINESS_TYPES, ENGINES } from '../../shared/config/businessTypes.js';
import { MODULES } from '../../shared/config/modules.js';
import { BusinessRuleError, ConflictError, ForbiddenError, NotFoundError, PlanLimitError, ValidationError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';
import { businessesRepository as repo } from './businesses.repository.js';
import { invalidateTenantContext } from './tenantContext.service.js';
import { provisionBusiness } from './provisioning.service.js';
import { assertPlatformOpen, canChoosePlatform } from './platformAvailability.js';
import { planFitsBusiness } from '../subscriptions/entitlements.js';
import { paymentsInfo, sellablePlans } from '../subscriptions/checkout.service.js';
import { catalogSampleService } from '../catalog/catalog.sample.service.js';

const hashBody = (body) => createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex');

export const businessesService = {
  /**
   * "Add business" catalogue for the owner: the 15 platforms (config + Platform Admin availability), the paid plans
   * each one can buy, trial length and whether online payment (Stripe) is configured.
   */
  async catalog(auth) {
    const [defs, engines, plans] = await Promise.all([repo.platformDefinitions(mainDb), repo.engineConfigs(mainDb), repo.publicPlans(mainDb)]);
    const defBy = new Map(defs.map((d) => [d.key, d]));
    const engineOn = new Map(engines.map((e) => [e.key, e.isEnabled]));
    const trial = plans.find((p) => p.isTrial);
    const platforms = Object.values(BUSINESS_TYPES).map((t) => {
      const d = defBy.get(t.key);
      const comingSoon = !canChoosePlatform(t.key);
      const available = !comingSoon && (d ? d.isEnabled && d.isAvailable : true) && engineOn.get(t.engine) !== false && (t.engine !== 'health' || env.HEALTH_ENABLED);
      return { key: t.key, slug: t.slug, name: t.name, engine: t.engine, engineName: ENGINES[t.engine]?.name, launch: t.launch, theme: t.theme, available, comingSoon, plans: sellablePlans(plans, { engine: t.engine, type: t.key }) };
    });
    return { data: { canAdd: Boolean(auth.isOwner), platforms, trialDays: trial?.trialDays ?? 14, payments: paymentsInfo() } };
  },

  /**
   * Owner adds another business (platform) under the account. It always starts on the free trial; when a paid plan
   * is chosen the client continues to Stripe Checkout for the new business. An optional Idempotency-Key makes a
   * double-click or retry return the same business instead of creating two.
   */
  async create(auth, input, requestKey) {
    if (!auth.isOwner) throw new ForbiddenError('Only the Super Admin can add businesses.');
    if (requestKey && !/^[\w:.-]{8,128}$/.test(requestKey)) throw new ValidationError({ 'Idempotency-Key': ['Invalid format.'] });
    const { planKey, interval, sampleData = true, ...fields } = input;
    assertPlatformOpen(fields.type);
    if (planKey) {
      const type = BUSINESS_TYPES[fields.type];
      const plan = await repo.planByKey(mainDb, planKey);
      if (!plan || plan.isTrial || plan.visibility !== 'public' || !planFitsBusiness(plan, { engine: type.engine, type: type.key })) {
        throw new BusinessRuleError('This plan is not available for the chosen platform.', 'PLAN_NOT_AVAILABLE');
      }
    }
    const requestHash = hashBody(input);
    if (requestKey) {
      const replay = await this.replay(auth, requestKey, requestHash);
      if (replay) return replay;
    }
    const account = await repo.account(mainDb, auth.accountId);
    let business;
    try {
      ({ business } = await withSystem(async (tx) => {
        const key = requestKey ? await repo.claimRequestKey(tx, auth.accountId, requestKey, requestHash) : null;
        const out = await provisionBusiness(tx, { accountId: auth.accountId, ownerUserId: auth.userId, country: account.country, currency: fields.currency || account.currency, ...fields });
        await writeAudit(tx, { accountId: auth.accountId, businessId: out.business.id, userId: auth.userId }, 'business.created', { entity: 'business', entityId: out.business.id, after: { type: fields.type, name: fields.name, intendedPlan: planKey ?? null, interval: interval ?? null } });
        if (key) await repo.completeRequestKey(tx, key.id, { businessId: out.business.id });
        return out;
      }));
    } catch (err) {
      // A concurrent duplicate committed first: return its business.
      if (err?.code === 'P2002' && requestKey) {
        const replay = await this.replay(auth, requestKey, requestHash);
        if (replay) return replay;
      }
      throw err;
    }
    invalidateTenantContext();
    // Starter menu / products for the platform (its own transaction; never blocks the new business).
    if (sampleData) await catalogSampleService.loadForNewBusiness(business.id, { userId: auth.userId });
    return { data: business, replayed: false };
  },

  async replay(auth, requestKey, requestHash) {
    // idempotency_keys is under RLS and there is no tenant yet: read through the system path, scoped by account.
    const found = await withSystem((tx) => repo.findRequestKey(tx, auth.accountId, requestKey));
    if (!found || found.expiresAt < new Date()) return null;
    if (found.requestHash !== requestHash) throw new ConflictError('This Idempotency-Key was used with a different request.', 'IDEMPOTENCY_MISMATCH');
    if (!found.response?.businessId) throw new ConflictError('The original request is still being processed.', 'IDEMPOTENCY_IN_PROGRESS');
    return { data: await repo.business(mainDb, found.response.businessId), replayed: true };
  },

  async current(ctx) {
    const b = await repo.findWithSettings(mainDb, ctx.businessId);
    if (!b) throw new NotFoundError('Business');
    return { data: { ...b, typeConfig: BUSINESS_TYPES[b.type] } };
  },

  async update(ctx, input) {
    const before = await repo.findWithSettings(mainDb, ctx.businessId);
    const data = await repo.update(mainDb, ctx.businessId, input);
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'business.updated', { entity: 'business', entityId: ctx.businessId, before, after: input }));
    invalidateTenantContext();
    return { data };
  },

  async updateSettings(ctx, input) {
    // `data` holds free-form settings (loyalty, requireCashSession …): merge keys so one screen cannot wipe another's.
    if (input.data) input = { ...input, data: { ...((await repo.settings(mainDb, ctx.businessId))?.data || {}), ...input.data } };
    const data = await repo.updateSettings(mainDb, ctx.businessId, input);
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'business.settings.updated', { entity: 'business_settings', entityId: ctx.businessId, after: input }));
    invalidateTenantContext();
    return { data };
  },

  /**
   * Modules for Settings: the business type's own modules first, then the engine's extra modules (made for other
   * store types). Each says whether this plan includes it and, if not, which plans do — gating stays in config.
   */
  async modules(ctx) {
    const type = BUSINESS_TYPES[ctx.businessType];
    const [sub, plans] = await Promise.all([repo.subscription(mainDb, ctx.businessId), mainDb.plan.findMany({ where: { isArchived: false, isTrial: false, visibility: 'public' }, orderBy: { sortOrder: 'asc' } })]);
    const planModules = sub?.plan?.modules || [];
    const fitting = plans.filter((p) => planFitsBusiness(p, { engine: type.engine, type: type.key }));
    const list = Object.entries(MODULES)
      .filter(([, m]) => !m.engine || m.engine === type.engine)
      .map(([key, m]) => {
        const inPlan = planModules.includes('*') || planModules.includes(key) || !!m.always;
        return { key, name: m.name, engine: m.engine, always: !!m.always, requires: m.requires || [], default: type.modules.includes(key), forType: !m.engine || type.modules.includes(key), enabled: ctx.modules.includes(key), inPlan,
          availableIn: inPlan ? [] : fitting.filter((p) => p.modules.includes('*') || p.modules.includes(key)).map((p) => p.name) };
      })
      .sort((a, b) => Number(b.forType) - Number(a.forType));
    return { data: list, plan: sub?.plan ? { key: sub.plan.key, name: sub.plan.name, isTrial: sub.plan.isTrial, status: sub.status } : null };
  },

  async toggleModule(ctx, moduleKey, enabled) {
    const m = MODULES[moduleKey];
    const type = BUSINESS_TYPES[ctx.businessType];
    if (!m || (m.engine && m.engine !== type.engine)) throw new NotFoundError('Module');
    if (m.always) throw new ForbiddenError('This module is always on.', 'MODULE_LOCKED');
    const sub = await repo.subscription(mainDb, ctx.businessId);
    const planModules = sub?.plan?.modules || [];
    if (enabled && !planModules.includes('*') && !planModules.includes(moduleKey)) throw new PlanLimitError('Upgrade your plan to use this module.', 'MODULE_NOT_IN_PLAN', { module: moduleKey });
    await repo.upsertModule(mainDb, { accountId: ctx.accountId, businessId: ctx.businessId, moduleKey, enabled });
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, enabled ? 'module.enabled' : 'module.disabled', { entity: 'module', entityId: moduleKey }));
    invalidateTenantContext();
    return this.modules({ ...ctx, modules: enabled ? [...ctx.modules, moduleKey] : ctx.modules.filter((k) => k !== moduleKey) });
  },

  /** /me/entitlements: what the UI may show; the server enforces the same rules. */
  entitlements(ctx) {
    const { accountId, businessId, businessName, businessType, engine, currency, timezone, role, permissions, limits, modules, plan, settings, labels } = ctx;
    return { data: { accountId, businessId, businessName, businessType, engine, currency, timezone, role, permissions, limits, modules, plan, settings, labels, typeConfig: BUSINESS_TYPES[businessType] } };
  },
};
