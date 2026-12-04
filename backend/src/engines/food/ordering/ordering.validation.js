import { z } from 'zod';

const uuid = z.string().uuid();
export const orderParams = z.object({ orderId: uuid });
export const fireBody = z.object({ course: z.number().int().min(0).max(10) });
export const repeatBody = z.object({ lineIds: z.array(uuid).min(1).max(100).optional(), send: z.boolean().default(true) });
export const prebillBody = z.object({ markTable: z.boolean().default(true) });
export const splitEqualQuery = z.object({ ways: z.coerce.number().int().min(2).max(50) });
export const moveItemsBody = z.object({ toTableId: uuid, lineIds: z.array(uuid).min(1).max(200).optional(), ticketId: uuid.optional() })
  .refine((b) => b.lineIds?.length || b.ticketId, { message: 'Choose items or a kitchen ticket to move' });
