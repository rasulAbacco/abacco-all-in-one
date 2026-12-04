import { mainDb } from '../../shared/db/mainClient.js';
import { TtlCache } from '../../shared/cache/redis.js';
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { computeLimits, computeModules, computePlanState } from '../subscriptions/entitlements.js';

const cache = new TtlCache(10_000);

/**
 * Builds the request tenant context from the user's access row. Identity tables (user_business_access, roles,
 * businesses, business_modules, subscriptions) are outside RLS by design; this is the only reader for requests.
 */
export async function loadTenantContext(userId, businessId) {
  const key = `${userId}:${businessId}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const access = await mainDb.userBusinessAccess.findUnique({
    where: { userId_businessId: { userId, businessId } },
    include: { role: true, business: { include: { settings: true, modules: true } } },
  });
  if (!access || !access.isActive || !access.business.isActive || access.business.deletedAt) {
    cache.set(key, null);
    return null;
  }
  const ctx = await businessContext(access.business, {
    role: { id: access.role.id, key: access.role.key, name: access.role.name, level: access.role.level },
    permissions: access.role.permissions,
    limits: access.role.limits || {},
  });
  cache.set(key, ctx);
  return ctx;
}

/** Business part of a request context (plan, modules, settings); the caller adds who is acting. */
async function businessContext(b, actor) {
  const businessId = b.id;
  const [subscription, platformDef, engineCfg] = await Promise.all([
    mainDb.subscription.findUnique({ where: { businessId }, include: { plan: true } }),
    mainDb.platformDefinition.findUnique({ where: { key: b.type } }),
    mainDb.engineConfig.findUnique({ where: { key: b.engine } }),
  ]);
  const platformDisabled = platformDef?.isEnabled === false || engineCfg?.isEnabled === false;
  const planState = computePlanState(subscription);
  return {
    accountId: b.accountId,
    businessId: b.id,
    businessName: b.name,
    businessType: b.type,
    engine: b.engine,
    currency: b.currency,
    timezone: b.timezone,
    ...actor,
    modules: computeModules({ businessType: b.type, businessModules: b.modules, plan: subscription?.plan, subscription, platformDisabled }),
    plan: {
      key: subscription?.plan?.key ?? null, name: subscription?.plan?.name ?? null, ...planState,
      limitedMode: subscription?.limitedMode ?? 'sell_only', periodEnd: subscription?.currentPeriodEnd ?? null,
      limits: computeLimits(subscription?.plan, subscription),
    },
    platformDisabled,
    settings: {
      pricesIncludeTax: b.settings?.pricesIncludeTax ?? false,
      serviceChargeRate: Number(b.settings?.serviceChargeRate ?? 0),
      maxDiscountPercent: Number(b.settings?.maxDiscountPercent ?? 10),
      roundingIncrementCents: b.settings?.roundingIncrementCents ?? 1,
      defaultTaxGroupId: b.settings?.defaultTaxGroupId ?? null,
      invoicePrefix: b.settings?.invoicePrefix ?? 'INV',
      orderPrefix: b.settings?.orderPrefix ?? 'ORD',
      requireCashSession: b.settings?.data?.requireCashSession ?? true,
      loyalty: { pointsPerUnit: 1, pointValueCents: 1, ...(b.settings?.data?.loyalty || {}) },
      receiptHeader: b.settings?.receiptHeader ?? null,
      receiptFooter: b.settings?.receiptFooter ?? null,
    },
    labels: BUSINESS_TYPES[b.type]?.labels || {},
  };
}

const publicCache = new TtlCache(10_000);

/**
 * Context for public, token-scoped callers without a user (self-order kiosk device, table QR code): the business's
 * plan, modules and settings with no role and no permissions. Null when the business is missing or inactive.
 */
export async function loadBusinessContext(businessId) {
  const hit = publicCache.get(businessId);
  if (hit !== undefined) return hit;
  const b = await mainDb.business.findUnique({ where: { id: businessId }, include: { settings: true, modules: true } });
  const ctx = !b || !b.isActive || b.deletedAt ? null : await businessContext(b, { role: { id: null, key: 'public', name: 'Public', level: 0 }, permissions: [], limits: {} });
  publicCache.set(businessId, ctx);
  return ctx;
}

/** Called after role, module, settings or subscription changes. */
export function invalidateTenantContext({ userId, businessId } = {}) {
  if (userId && businessId) cache.delete(`${userId}:${businessId}`);
  else cache.clear();
  if (businessId) publicCache.delete(businessId); else publicCache.clear();
}
