import { withTenant } from '../../../shared/db/transaction.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { foodSettingsRepository as repo } from './settings.repository.js';

export const FOOD_SETTINGS_DEFAULTS = Object.freeze({
  tableCleaning: false,
  autoGratuity: { enabled: false, minGuests: 8, ratePercent: 18 },
  coursesEnabled: true,
  defaultCourse: 1,
  kds: { soundAlerts: true, warnPercent: 75, bumpToServed: false },
  dayparts: [
    { key: 'breakfast', label: 'Breakfast', startHour: 5, endHour: 11 },
    { key: 'lunch', label: 'Lunch', startHour: 11, endHour: 16 },
    { key: 'dinner', label: 'Dinner', startHour: 16, endHour: 22 },
    { key: 'late', label: 'Late night', startHour: 22, endHour: 5 },
  ],
  tipPool: { poolPercent: 100, basis: 'hours', positions: [] },
  reservation: { defaultDurationMin: 90, depositPerGuestCents: 0, largePartySize: 8 },
});

const merge = (stored = {}) => {
  const d = FOOD_SETTINGS_DEFAULTS;
  return {
    ...d, ...stored,
    autoGratuity: { ...d.autoGratuity, ...(stored.autoGratuity || {}) },
    kds: { ...d.kds, ...(stored.kds || {}) },
    tipPool: { ...d.tipPool, ...(stored.tipPool || {}) },
    reservation: { ...d.reservation, ...(stored.reservation || {}) },
    dayparts: stored.dayparts?.length ? stored.dayparts : d.dayparts,
  };
};

/** Public helper for other food features (inside their transaction). */
export async function getFoodSettings(tx, ctx) {
  const row = await repo.get(tx, ctx);
  return merge(row?.data);
}

/** Service charge rate to apply when a party is seated (auto-gratuity for large parties). */
export function autoGratuityRate(settings, guests) {
  const ag = settings.autoGratuity;
  return ag?.enabled && guests >= ag.minGuests ? ag.ratePercent : undefined;
}

export const foodSettingsService = {
  get: (ctx) => withTenant(ctx, async (tx) => ({ data: await getFoodSettings(tx, ctx) })),
  update: (ctx, input) => withTenant(ctx, async (tx) => {
    const before = (await repo.get(tx, ctx))?.data || {};
    const next = { ...before, ...input };
    await repo.upsert(tx, ctx, next);
    await writeAudit(tx, ctx, 'food.settings.updated', { entity: 'food_settings', entityId: ctx.businessId, before, after: next });
    return { data: merge(next) };
  }),
};
