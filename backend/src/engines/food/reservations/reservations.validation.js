import { z } from 'zod';

const uuid = z.string().uuid();
export const RESERVATION_STATUSES = ['BOOKED', 'CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];
export const DEPOSIT_STATUSES = ['NONE', 'REQUESTED', 'PAID', 'APPLIED', 'REFUNDED', 'FORFEITED'];
export const reservationBody = z.object({
  customerId: uuid.nullable().optional(), guestName: z.string().trim().min(1).max(120), phone: z.string().max(30).optional(), email: z.string().email().optional(),
  partySize: z.number().int().min(1).max(200), reservedFor: z.string().datetime(), durationMin: z.number().int().min(15).max(600).default(90),
  tableId: uuid.nullable().optional(), depositCents: z.number().int().min(0).default(0), notes: z.string().max(500).optional(),
  source: z.enum(['phone', 'walk_in', 'online', 'app']).default('phone'),
});
export const reservationUpdate = reservationBody.partial();
export const listQuery = z.object({ date: z.string().date().optional(), to: z.string().date().optional(), status: z.string().max(60).optional() });
export const statusBody = z.object({ status: z.enum(['CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']), tableId: uuid.optional() });
export const depositBody = z.object({ status: z.enum(DEPOSIT_STATUSES), amountCents: z.number().int().min(0).max(1e9).optional(), reference: z.string().trim().max(80).optional() });
export const suggestQuery = z.object({ reservedFor: z.string().datetime(), partySize: z.coerce.number().int().min(1).max(200), durationMin: z.coerce.number().int().min(15).max(600).default(90), excludeId: uuid.optional() });
