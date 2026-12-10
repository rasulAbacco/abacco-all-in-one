import { withTenant } from '../../../shared/db/transaction.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { env } from '../../../shared/config/env.js';
import { BusinessRuleError } from '../../../shared/errors/index.js';
import { encrypt } from '../../../shared/crypto/index.js';
import { PICKUP_DEFAULTS } from '../pickup/pickup.rules.js';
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
  // Counter service (platforms with counterService in their config, e.g. Coffee shop). Stamp card: one stamp per
  // drink (items made at a barista / bar / juice station, or the categories picked here); the reward is a free drink.
  counter: { stampsEnabled: true, stampsRequired: 9, stampCategoryIds: [], tipPercents: [10, 15, 20], autoPrintLabels: false },
  // Pickup screen (platforms with pickupScreen): chime and spoken call-out when a number turns ready, first names on
  // the customer screen, how long a ready number stays up, an optional headline and the words spoken.
  pickup: { ...PICKUP_DEFAULTS },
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
    // Card at the kiosk: 'off' (pay at the counter only), 'stripe' (Stripe Terminal reader per kiosk) or 'test'
    // (simulated reader, never in production). The Stripe key is stored encrypted and never sent back.
    cardPayments: 'off', payAtCounter: true, stripeKeyEnc: null,
    // Pay on the guest's phone by scanning a QR on the kiosk: 'off', 'stripe' (Stripe Checkout with the same key;
    // cards, Apple Pay, Google Pay; confirmed automatically) or 'upi' (UPI apps, INR only; staff confirm at the counter).
    phonePay: 'off', upiId: null, upiName: '',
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
    counter: { ...d.counter, ...(stored.counter || {}) },
    pickup: { ...d.pickup, ...(stored.pickup || {}) },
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

/** Settings as the back office sees them: the kiosk Stripe key is replaced by "set / test or live". */
export function publicFoodSettings(settings) {
  const { stripeKeyEnc, ...kiosk } = settings.kiosk;
  return { ...settings, kiosk: { ...kiosk, stripeKeySet: !!stripeKeyEnc, testPaymentsAllowed: !env.isProd } };
}

export const foodSettingsService = {
  get: (ctx) => withTenant(ctx, async (tx) => ({ data: publicFoodSettings(await getFoodSettings(tx, ctx)) })),
  update: (ctx, input) => withTenant(ctx, async (tx) => {
    const before = (await repo.get(tx, ctx))?.data || {};
    const next = { ...before, ...input };
    if (input.counter) next.counter = { ...(before.counter || {}), ...input.counter };
    if (input.pickup) next.pickup = { ...(before.pickup || {}), ...input.pickup };
    if (input.kiosk) {
      const { stripeSecretKey, ...kiosk } = input.kiosk;
      if (kiosk.cardPayments === 'test' && env.isProd) throw new BusinessRuleError('The test card reader is not available on the live system.', 'TEST_PAYMENTS_OFF');
      next.kiosk = { ...(before.kiosk || {}), ...kiosk, qrVersion: before.kiosk?.qrVersion ?? FOOD_SETTINGS_DEFAULTS.kiosk.qrVersion };
      if (stripeSecretKey !== undefined) next.kiosk.stripeKeyEnc = stripeSecretKey ? encrypt(stripeSecretKey) : null;
      if (next.kiosk.cardPayments === 'stripe' && !next.kiosk.stripeKeyEnc) throw new BusinessRuleError('Add the Stripe secret key to take cards on the kiosk.', 'STRIPE_KEY_REQUIRED');
      if (next.kiosk.phonePay === 'stripe' && !next.kiosk.stripeKeyEnc) throw new BusinessRuleError('Add the Stripe secret key to take phone payments by QR.', 'STRIPE_KEY_REQUIRED');
      if (next.kiosk.phonePay === 'upi' && !next.kiosk.upiId) throw new BusinessRuleError('Add your UPI ID (like shopname@okbank) to show a UPI QR.', 'UPI_ID_REQUIRED');
      if (next.kiosk.payAtCounter === false && (next.kiosk.cardPayments || 'off') === 'off' && (next.kiosk.phonePay || 'off') === 'off') throw new BusinessRuleError('Keep at least one way to pay: at the counter, card at the kiosk or QR on the phone.', 'NO_PAYMENT_OPTION');
    }
    await repo.upsert(tx, ctx, next);
    const redact = (d) => (d?.kiosk?.stripeKeyEnc ? { ...d, kiosk: { ...d.kiosk, stripeKeyEnc: '[set]' } } : d);
    await writeAudit(tx, ctx, 'food.settings.updated', { entity: 'food_settings', entityId: ctx.businessId, before: redact(before), after: redact(next) });
    return { data: publicFoodSettings(merge(next)) };
  }),
};
