import { z } from 'zod';

const num = (min, max) => z.coerce.number({ invalid_type_error: 'Enter a number' }).min(min).max(max);
export const settingsFormSchema = z.object({
  tableCleaning: z.boolean(),
  coursesEnabled: z.boolean(),
  autoGratuity: z.object({ enabled: z.boolean(), minGuests: num(1, 100), ratePercent: num(0, 50) }),
  kds: z.object({ soundAlerts: z.boolean(), warnPercent: num(10, 100), bumpToServed: z.boolean() }),
  tipPool: z.object({ poolPercent: num(0, 100), basis: z.enum(['hours', 'equal']), positionsText: z.string().max(600) }),
  reservation: z.object({ defaultDurationMin: num(15, 600), depositPerGuest: num(0, 100000), largePartySize: num(1, 200) }),
  counter: z.object({ stampsEnabled: z.boolean(), stampsRequired: num(2, 50), tipPercentsText: z.string().max(40).regex(/^[\d.,\s]*$/, 'Numbers separated by commas, e.g. 10, 15, 20'), autoPrintLabels: z.boolean() }),
  pickup: z.object({
    chime: z.boolean(), announce: z.boolean(), showNames: z.boolean(), clearReadyAfterMinutes: num(0, 240),
    headline: z.string().max(80), voiceTemplate: z.string().min(3).max(120).refine((t) => t.includes('{number}'), 'Include {number} where the order number is spoken'),
  }),
  dayparts: z.array(z.object({ key: z.string().min(1).max(20), label: z.string().min(1).max(30), startHour: num(0, 24), endHour: num(0, 24) })).min(1).max(8),
});

export const toForm = (s) => ({
  tableCleaning: s.tableCleaning, coursesEnabled: s.coursesEnabled, autoGratuity: s.autoGratuity, kds: s.kds,
  tipPool: { poolPercent: s.tipPool.poolPercent, basis: s.tipPool.basis, positionsText: (s.tipPool.positions || []).join(', ') },
  reservation: { defaultDurationMin: s.reservation.defaultDurationMin, depositPerGuest: s.reservation.depositPerGuestCents / 100, largePartySize: s.reservation.largePartySize },
  dayparts: s.dayparts,
  pickup: { chime: s.pickup?.chime ?? true, announce: s.pickup?.announce ?? true, showNames: s.pickup?.showNames ?? true, clearReadyAfterMinutes: s.pickup?.clearReadyAfterMinutes ?? 20, headline: s.pickup?.headline ?? '', voiceTemplate: s.pickup?.voiceTemplate ?? 'Order {number}{name}, please collect your order' },
  counter: { stampsEnabled: s.counter?.stampsEnabled ?? true, stampsRequired: s.counter?.stampsRequired ?? 9, tipPercentsText: (s.counter?.tipPercents ?? [10, 15, 20]).join(', '), autoPrintLabels: !!s.counter?.autoPrintLabels },
});

export const fromForm = (f) => ({
  tableCleaning: f.tableCleaning, coursesEnabled: f.coursesEnabled, autoGratuity: f.autoGratuity, kds: f.kds, dayparts: f.dayparts,
  tipPool: { poolPercent: f.tipPool.poolPercent, basis: f.tipPool.basis, positions: f.tipPool.positionsText.split(',').map((x) => x.trim()).filter(Boolean) },
  reservation: { defaultDurationMin: f.reservation.defaultDurationMin, depositPerGuestCents: Math.round(f.reservation.depositPerGuest * 100), largePartySize: f.reservation.largePartySize },
  pickup: { ...f.pickup, headline: f.pickup.headline.trim(), voiceTemplate: f.pickup.voiceTemplate.trim() },
  counter: { stampsEnabled: f.counter.stampsEnabled, stampsRequired: f.counter.stampsRequired, autoPrintLabels: f.counter.autoPrintLabels, tipPercents: f.counter.tipPercentsText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n > 0 && n <= 50).slice(0, 4) },
});
