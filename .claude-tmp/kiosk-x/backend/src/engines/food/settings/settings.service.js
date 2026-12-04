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
  // Self-order kiosk and table QR ordering (module "kiosk").
  kiosk: {
    enabled: true, qrEnabled: true,
    welcomeTitle: 'Order here', welcomeSubtitle: 'Tap to start your order', accentColor: '#16a34a',
    orderTypes: ['DINE_IN', 'TAKEAWAY'],
    // When a pay-at-counter kiosk order goes to the kitchen: right away, or once it is paid at the till.
    kitchenTiming: 'after_payment',
    // Table QR orders join the table's bill and go to the kitchen right away (billed at the end, like a waiter order).
    qrSendToKitchen: true,
    askName: true, featuredProductIds: [], idleSeconds: 90, qrVersion: 1,
  },
});

const merge = (stored = {}) => {
  const d = FOOD_SETTINGS_DEFAULTS;
  return {
    ...d, ...stored,
    autoGratuity: { ...d.autoGratuity, ...(stored.autoGratuity || {}) },
    kds: { ...d.kds, ...(stored.kds || {}) },
    tipPool: { ...d.tipPool, ...(stored.tipPool || {}) },
    reservation: { ...d.reservation, ...(stored.reservation || {}) },
    kiosk: { ...d.kiosk, ...(stored.kiosk || {}) },
    dayparts: stored.dayparts?.length ? stored.dayparts : d.dayparts,
  };
};

/** Public helper for other food features (inside their transaction). */
export async function getFoodSettings(tx, ctx) {
  const row = await repo.get(tx, ctx);
  return merge(row?.data);
}

/** Table QR codes: a new version makes every printed code stop working (lost or copied codes). Returns the new version. */
export async function bumpKioskQrVersion(tx, ctx) {
  const stored = (await repo.get(tx, ctx))?.data || {};
  const qrVersion = (stored.kiosk?.qrVersion ?? FOOD_SETTINGS_DEFAULTS.kiosk.qrVersion) + 1;
  await repo.upsert(tx, ctx, { ...stored, kiosk: { ...(stored.kiosk || {}), qrVersion } });
  return qrVersion;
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
    if (input.kiosk) next.kiosk = { ...(before.kiosk || {}), ...input.kiosk, qrVersion: before.kiosk?.qrVersion ?? FOOD_SETTINGS_DEFAULTS.kiosk.qrVersion };
    await repo.upsert(tx, ctx, next);
    await writeAudit(tx, ctx, 'food.settings.updated', { entity: 'food_settings', entityId: ctx.businessId, before, after: next });
    return { data: merge(next) };
  }),
};
