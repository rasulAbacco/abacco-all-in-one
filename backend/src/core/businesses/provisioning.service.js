import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { DEFAULT_ROLES } from '../../shared/config/permissions.js';
import { BusinessRuleError } from '../../shared/errors/index.js';

/** Engines register defaults for new businesses (core never imports engines). */
const hooks = new Map();
export function registerProvisioningHook(engine, fn) {
  if (!hooks.has(engine)) hooks.set(engine, []);
  hooks.get(engine).push(fn);
}

// Plain "Tax" wording on every platform (no GST). The US rate starts at 0% until the owner enters their state rate
// (Settings → Tax; the POS warns while it is 0%); rupee businesses start at 5%.
const TAX_DEFAULTS = {
  US: { group: 'Tax', rates: [{ code: 'TAX', name: 'Tax', rate: 0 }] },
  IN: { group: 'Tax', rates: [{ code: 'TAX', name: 'Tax', rate: 5 }] },
};
const PAYMENT_DEFAULTS = {
  // UPI is an Indian payment system: not offered to US businesses.
  US: [['CASH', 'Cash'], ['CARD', 'Card'], ['MOBILE_WALLET', 'Mobile wallet'], ['CHECK', 'Check'], ['GIFT_CARD', 'Gift card'], ['HOUSE_ACCOUNT', 'House account']],
  IN: [['CASH', 'Cash'], ['CARD', 'Card'], ['UPI', 'UPI'], ['GIFT_CARD', 'Gift card'], ['HOUSE_ACCOUNT', 'Credit (due)']],
};

/**
 * Creates a business with settings, default roles, owner access, tax, payment methods, register, trial subscription
 * and engine defaults. Runs inside withSystem (no tenant yet).
 */
export async function provisionBusiness(tx, { accountId, ownerUserId, type, name, country = 'US', currency = 'USD', timezone = 'America/New_York', email, phone, address = {}, planKey = 'trial' }) {
  const def = BUSINESS_TYPES[type];
  if (!def) throw new BusinessRuleError('Unknown business type.', 'BAD_BUSINESS_TYPE');
  const platform = await tx.platformDefinition.findUnique({ where: { key: type } });
  if (platform && (!platform.isEnabled || !platform.isAvailable)) throw new BusinessRuleError('This platform is not available right now.', 'PLATFORM_UNAVAILABLE');

  const business = await tx.business.create({ data: { accountId, type, engine: def.engine, name, currency, timezone, email, phone, address, createdById: ownerUserId } });
  const ctx = { accountId, businessId: business.id, userId: ownerUserId };
  const scoped = { accountId, businessId: business.id };

  // Roles for this business type
  const roles = {};
  for (const key of def.roles) {
    const r = DEFAULT_ROLES[key];
    roles[key] = await tx.role.create({ data: { ...scoped, key, name: r.name, level: r.level, permissions: r.permissions, limits: r.limits, isSystem: true } });
  }
  await tx.userBusinessAccess.create({ data: { ...scoped, userId: ownerUserId, roleId: roles.OWNER.id } });

  // Tax: by country, but a rupee business always gets the rupee default (an account registered in the US can still
  // add an Indian outlet). Tax is added on top of prices; owners can switch to tax-inclusive in POS settings.
  const taxRegion = String(currency || '').toUpperCase() === 'INR' ? 'IN' : country;
  const taxDef = TAX_DEFAULTS[taxRegion] || TAX_DEFAULTS.US;
  const pricesIncludeTax = false;
  const group = await tx.taxGroup.create({ data: { ...scoped, name: taxDef.group, isDefault: true } });
  for (const r of taxDef.rates) {
    const rate = await tx.taxRate.create({ data: { ...scoped, code: r.code, name: r.name, rate: r.rate } });
    await tx.taxGroupRate.create({ data: { ...scoped, groupId: group.id, rateId: rate.id } });
  }
  await tx.businessSetting.create({ data: { businessId: business.id, accountId, defaultTaxGroupId: group.id, pricesIncludeTax, unitSystem: country === 'US' ? 'imperial' : 'metric', theme: def.theme } });

  // Payment methods, register, expense categories
  let sort = 0;
  // Grocery stores in the US take EBT (SNAP food benefits and EBT cash); config says which types (tenders.ebt).
  const extra = country === 'US' && def.tenders?.includes('EBT') ? [['EBT_SNAP', 'EBT SNAP'], ['EBT_CASH', 'EBT cash']] : [];
  for (const [method, label] of [...(PAYMENT_DEFAULTS[country] || PAYMENT_DEFAULTS.US), ...extra]) {
    await tx.paymentMethodConfig.create({ data: { ...scoped, method, label, sortOrder: sort++ } });
  }
  if (def.posMode !== 'none') await tx.register.create({ data: { ...scoped, name: 'Register 1', code: 'R1' } });
  for (const n of ['Rent', 'Utilities', 'Salaries', 'Supplies', 'Maintenance', 'Marketing', 'Other']) {
    await tx.expenseCategory.create({ data: { ...scoped, name: n } });
  }

  // Trial subscription (billing is per business)
  const plan = await tx.plan.findUnique({ where: { key: planKey } });
  if (plan) {
    const now = new Date();
    const end = new Date(now.getTime() + (plan.trialDays || 14) * 86400000);
    const sub = await tx.subscription.create({ data: { accountId, businessId: business.id, planId: plan.id, status: plan.isTrial ? 'TRIAL' : 'ACTIVE', currentPeriodEnd: end, trialEndsAt: plan.isTrial ? end : null, currency } });
    await tx.subscriptionEvent.create({ data: { subscriptionId: sub.id, type: 'created', toStatus: sub.status, details: { plan: plan.key } } });
  }

  for (const fn of hooks.get(def.engine) || []) await fn(tx, { ...ctx, business, type: def, roles });
  return { business, roles };
}
