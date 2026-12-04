import { z } from 'zod';

const num = (min, max) => z.coerce.number({ invalid_type_error: 'Enter a number' }).min(min).max(max);
export const settingsFormSchema = z.object({
  tableCleaning: z.boolean(),
  coursesEnabled: z.boolean(),
  autoGratuity: z.object({ enabled: z.boolean(), minGuests: num(1, 100), ratePercent: num(0, 50) }),
  kds: z.object({ soundAlerts: z.boolean(), warnPercent: num(10, 100), bumpToServed: z.boolean() }),
  tipPool: z.object({ poolPercent: num(0, 100), basis: z.enum(['hours', 'equal']), positionsText: z.string().max(600) }),
  reservation: z.object({ defaultDurationMin: num(15, 600), depositPerGuest: num(0, 100000), largePartySize: num(1, 200) }),
  dayparts: z.array(z.object({ key: z.string().min(1).max(20), label: z.string().min(1).max(30), startHour: num(0, 24), endHour: num(0, 24) })).min(1).max(8),
});

export const toForm = (s) => ({
  tableCleaning: s.tableCleaning, coursesEnabled: s.coursesEnabled, autoGratuity: s.autoGratuity, kds: s.kds,
  tipPool: { poolPercent: s.tipPool.poolPercent, basis: s.tipPool.basis, positionsText: (s.tipPool.positions || []).join(', ') },
  reservation: { defaultDurationMin: s.reservation.defaultDurationMin, depositPerGuest: s.reservation.depositPerGuestCents / 100, largePartySize: s.reservation.largePartySize },
  dayparts: s.dayparts,
});

export const fromForm = (f) => ({
  tableCleaning: f.tableCleaning, coursesEnabled: f.coursesEnabled, autoGratuity: f.autoGratuity, kds: f.kds, dayparts: f.dayparts,
  tipPool: { poolPercent: f.tipPool.poolPercent, basis: f.tipPool.basis, positions: f.tipPool.positionsText.split(',').map((x) => x.trim()).filter(Boolean) },
  reservation: { defaultDurationMin: f.reservation.defaultDurationMin, depositPerGuestCents: Math.round(f.reservation.depositPerGuest * 100), largePartySize: f.reservation.largePartySize },
});
