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
}).strict();
