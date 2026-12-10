import { z } from 'zod';

const hour = z.number().int().min(0).max(24);
export const daypartSchema = z.object({ key: z.string().trim().min(1).max(20), label: z.string().trim().min(1).max(30), startHour: hour, endHour: hour });

/** Restaurant settings (stored as JSON in food_settings; every field optional on update). */
export const foodSettingsBody = z.object({
  tableCleaning: z.boolean().optional(),
  autoGratuity: z.object({ enabled: z.boolean(), minGuests: z.number().int().min(1).max(100), ratePercent: z.number().min(0).max(50) }).optional(),
  coursesEnabled: z.boolean().optional(),
  defaultCourse: z.number().int().min(1).max(10).optional(),
  kds: z.object({ soundAlerts: z.boolean(), warnPercent: z.number().int().min(10).max(100), bumpToServed: z.boolean() }).partial().optional(),
  dayparts: z.array(daypartSchema).min(1).max(8).optional(),
  tipPool: z.object({ poolPercent: z.number().min(0).max(100), basis: z.enum(['hours', 'equal']), positions: z.array(z.string().trim().min(1).max(40)).max(30) }).partial().optional(),
  reservation: z.object({ defaultDurationMin: z.number().int().min(15).max(600), depositPerGuestCents: z.number().int().min(0).max(1e7), largePartySize: z.number().int().min(1).max(200) }).partial().optional(),
  // Counter service (coffee shop): stamp card, tip prompt choices, cup labels printed after each sale.
  counter: z.object({
    stampsEnabled: z.boolean(), stampsRequired: z.number().int().min(2).max(50),
    stampCategoryIds: z.array(z.string().uuid()).max(100),
    tipPercents: z.array(z.number().min(0).max(50)).max(4), autoPrintLabels: z.boolean(),
  }).partial().strict().optional(),
  // Pickup screen: chime, spoken call-out ("Order {number}{name}, please collect your order"), names, ready time-out.
  pickup: z.object({
    chime: z.boolean(), announce: z.boolean(), showNames: z.boolean(),
    clearReadyAfterMinutes: z.number().int().min(0).max(240), collectedShown: z.number().int().min(0).max(30),
    headline: z.string().trim().max(80),
    voiceTemplate: z.string().trim().min(3).max(120).refine((t) => t.includes('{number}'), 'Include {number} where the order number is spoken'),
  }).partial().strict().optional(),
  kiosk: z.object({
    enabled: z.boolean(), qrEnabled: z.boolean(),
    welcomeTitle: z.string().trim().min(1).max(60), welcomeSubtitle: z.string().trim().max(120),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #16a34a'),
    orderTypes: z.array(z.enum(['DINE_IN', 'TAKEAWAY'])).min(1).max(2),
    kitchenTiming: z.enum(['on_order', 'after_payment']), qrSendToKitchen: z.boolean(), askName: z.boolean(),
    featuredProductIds: z.array(z.string().uuid()).max(24), idleSeconds: z.number().int().min(30).max(600),
    cardPayments: z.enum(['off', 'stripe', 'test']), payAtCounter: z.boolean(),
    phonePay: z.enum(['off', 'stripe', 'upi']),
    upiId: z.string().trim().regex(/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/, 'Use a UPI ID like shopname@okhdfcbank').nullable(),
    upiName: z.string().trim().max(50),
    // Write-only: the business's Stripe secret / restricted key for Terminal (null removes it).
    stripeSecretKey: z.string().trim().regex(/^(sk|rk)_(test|live)_[A-Za-z0-9]{10,200}$/, 'Paste a Stripe secret key (sk_…) or restricted key (rk_…)').nullable(),
  }).partial().strict().optional(),
}).strict();
