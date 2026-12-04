import { z } from 'zod';

const uuid = z.string().uuid();
export const WAITLIST_STATUSES = ['WAITING', 'NOTIFIED', 'SEATED', 'LEFT', 'CANCELLED'];
export const waitlistBody = z.object({ guestName: z.string().trim().min(1).max(120), phone: z.string().trim().max(30).optional(), partySize: z.number().int().min(1).max(100), quotedMinutes: z.number().int().min(0).max(300).default(15), notes: z.string().max(300).optional() });
export const waitlistUpdate = waitlistBody.partial();
export const listQuery = z.object({ view: z.enum(['active', 'today']).default('active') });
export const seatBody = z.object({ tableId: uuid });
export const statusBody = z.object({ status: z.enum(['NOTIFIED', 'LEFT', 'CANCELLED']) });
