import { z } from 'zod';

export const reservationFormSchema = z.object({
  guestName: z.string().trim().min(1, 'Guest name is required').max(120),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  email: z.string().trim().email('Not a valid email').optional().or(z.literal('')),
  partySize: z.coerce.number().int().min(1, 'At least 1 guest').max(200),
  date: z.string().date('Pick a date'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Pick a time'),
  durationMin: z.coerce.number().int().min(15).max(600),
  tableId: z.string().optional(),
  deposit: z.coerce.number().min(0).max(100000),
  source: z.enum(['phone', 'walk_in', 'online', 'app']),
  notes: z.string().max(500).optional(),
});

/** Form values → API body (local date + time → ISO instant). */
export function toReservationBody(v) {
  return {
    guestName: v.guestName, phone: v.phone || undefined, email: v.email || undefined, partySize: v.partySize,
    reservedFor: new Date(`${v.date}T${v.time}:00`).toISOString(), durationMin: v.durationMin, tableId: v.tableId || null,
    depositCents: Math.round((v.deposit || 0) * 100), source: v.source, notes: v.notes || undefined,
  };
}

export const waitlistFormSchema = z.object({
  guestName: z.string().trim().min(1, 'Name is required').max(120),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  partySize: z.coerce.number().int().min(1).max(100),
  quotedMinutes: z.coerce.number().int().min(0).max(300),
  notes: z.string().max(300).optional(),
});
