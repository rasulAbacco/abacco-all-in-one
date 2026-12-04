import { z } from 'zod';
import { listQuery } from '../../shared/utils/pagination.js';

const uuid = z.string().uuid();
export const staffBody = z.object({
  userId: uuid.nullable().optional(), employeeCode: z.string().max(30).nullable().optional(), name: z.string().trim().min(1).max(120), phone: z.string().max(30).nullable().optional(),
  email: z.string().email().nullable().optional(), position: z.string().max(60).nullable().optional(), hourlyRateCents: z.number().int().min(0).max(1e7).default(0),
  hiredAt: z.string().date().nullable().optional(), status: z.enum(['active', 'inactive']).default('active'), certifications: z.array(z.object({ name: z.string().max(80), expiresOn: z.string().date().optional() })).max(20).default([]),
});
export const staffUpdate = staffBody.partial();
export const staffListQuery = listQuery.extend({ status: z.enum(['active', 'inactive']).optional() });
export const clockBody = z.object({ staffId: uuid.optional(), note: z.string().max(200).optional(), tipsDeclaredCents: z.number().int().min(0).optional() });
export const timeEntryUpdate = z.object({ clockInAt: z.string().datetime().optional(), clockOutAt: z.string().datetime().nullable().optional(), breakMinutes: z.number().int().min(0).max(600).optional(), note: z.string().max(200).optional(), reason: z.string().trim().min(2).max(200) });
export const rangeQuery = z.object({ from: z.string().date().optional(), to: z.string().date().optional(), staffId: uuid.optional() });
export const shiftBody = z.object({ staffId: uuid, startsAt: z.string().datetime(), endsAt: z.string().datetime(), role: z.string().max(40).optional(), note: z.string().max(200).optional() }).refine((s) => new Date(s.endsAt) > new Date(s.startsAt), { message: 'Shift must end after it starts', path: ['endsAt'] });
export const shiftUpdate = z.object({ startsAt: z.string().datetime().optional(), endsAt: z.string().datetime().optional(), role: z.string().max(40).optional(), note: z.string().max(200).optional(), status: z.enum(['scheduled', 'published', 'cancelled']).optional() });
export const leaveBody = z.object({ staffId: uuid.optional(), type: z.enum(['vacation', 'sick', 'personal', 'unpaid', 'other']), startsOn: z.string().date(), endsOn: z.string().date(), reason: z.string().max(300).optional() }).refine((l) => l.endsOn >= l.startsOn, { message: 'End date is before start date', path: ['endsOn'] });
export const leaveDecision = z.object({ decision: z.enum(['approved', 'rejected']) });
