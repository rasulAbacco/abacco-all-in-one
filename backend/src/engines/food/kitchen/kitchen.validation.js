import { z } from 'zod';

const uuid = z.string().uuid();
export const STATION_KINDS = ['kitchen', 'bar', 'grill', 'cold', 'dessert', 'barista', 'juice', 'expo'];
export const stationBody = z.object({ name: z.string().trim().min(1).max(40), kind: z.enum(STATION_KINDS).default('kitchen'), printerKey: z.string().max(40).nullable().optional(), targetMinutes: z.number().int().min(1).max(240).default(15), sortOrder: z.number().int().default(0), isActive: z.boolean().default(true) });
export const boardQuery = z.object({ stationId: uuid.optional(), view: z.enum(['active', 'history']).default('active') });
export const findQuery = z.object({ q: z.string().trim().min(1).max(40).optional(), orderId: uuid.optional() }).refine((x) => x.q || x.orderId, { message: 'Give a KOT number or an order' });
export const ticketStatusBody = z.object({ status: z.enum(['ACCEPTED', 'IN_PROGRESS', 'READY', 'SERVED', 'CANCELLED']) });
export const itemStatusBody = z.object({ status: z.enum(['IN_PROGRESS', 'READY']) });
export const priorityBody = z.object({ priority: z.enum(['NORMAL', 'RUSH']) });
export const routesBody = z.object({ routes: z.array(z.object({ categoryId: uuid, stationId: uuid })).max(500) });
export const remakeBody = z.object({ itemIds: z.array(uuid).max(50).optional(), reason: z.string().trim().max(120).optional() });
