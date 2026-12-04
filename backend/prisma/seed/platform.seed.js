import { SEED_PLANS } from '../../src/shared/config/plans.js';
import { BUSINESS_TYPES, ENGINES } from '../../src/shared/config/businessTypes.js';

const INTEGRATIONS = [
  ['stripe', 'payments', 'Stripe (business own account)', ['payments', 'terminal']],
  ['square', 'payments', 'Square', ['payments', 'terminal']],
  ['external-card', 'payments', 'External card machine', ['payments']],
  ['quickbooks', 'accounting', 'QuickBooks Online', ['accounting.export']],
  ['xero', 'accounting', 'Xero', ['accounting.export']],
  ['doordash', 'delivery', 'DoorDash', ['orders.in']],
  ['ubereats', 'delivery', 'Uber Eats', ['orders.in']],
  ['smtp', 'email', 'SMTP email', ['email']],
  ['twilio', 'sms', 'Twilio SMS', ['sms']],
  ['clearinghouse', 'healthcare', 'Claims clearinghouse', ['claims']],
  ['channel-manager', 'hotel', 'Hotel channel manager', ['availability.sync']],
];

/** Idempotent platform reference data. */
export async function seedPlatform(db) {
  for (const p of SEED_PLANS) {
    const data = { name: p.name, engines: p.engines, businessTypes: p.businessTypes || [], monthlyPriceCents: p.monthlyPriceCents, yearlyPriceCents: p.yearlyPriceCents, trialDays: p.trialDays ?? 14, isTrial: !!p.isTrial, modules: p.modules, maxUsers: p.maxUsers, maxBranches: p.maxBranches, maxDevices: p.maxDevices, maxStorageMb: p.maxStorageMb ?? 2048, visibility: p.visibility || 'public', sortOrder: p.sortOrder };
    await db.plan.upsert({ where: { key: p.key }, update: {}, create: { key: p.key, ...data } });
  }
  for (const t of Object.values(BUSINESS_TYPES)) {
    await db.platformDefinition.upsert({ where: { key: t.key }, update: { engine: t.engine, name: t.name }, create: { key: t.key, engine: t.engine, name: t.name, settings: { launch: t.launch } } });
  }
  for (const e of Object.values(ENGINES)) {
    await db.engineConfig.upsert({ where: { key: e.key }, update: { name: e.name }, create: { key: e.key, name: e.name } });
  }
  for (const [key, category, name, capabilities] of INTEGRATIONS) {
    await db.integrationProvider.upsert({ where: { key }, update: {}, create: { key, category, name, capabilities, status: 'manual' } });
  }
  const settings = { expiry: { graceDays: 7, limitedDays: 15, limitedMode: 'sell_only', closureDays: 90 }, maintenance: { enabled: false, message: '' }, backup: { provider: 'render-pitr', lastVerifiedAt: null, retentionDays: 30 } };
  for (const [key, value] of Object.entries(settings)) await db.platformSetting.upsert({ where: { key }, update: {}, create: { key, value } });
  for (const [key, description] of [['offline.bridge', 'Device Bridge pairing'], ['health.enabled', 'Healthcare platforms (needs HIPAA workspace + BAA)'], ['public.api', 'Public API keys']]) {
    await db.featureFlag.upsert({ where: { key }, update: {}, create: { key, description, isEnabled: key !== 'public.api' } });
  }
}
