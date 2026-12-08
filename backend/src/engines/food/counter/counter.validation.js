import { z } from 'zod';

export const orderParams = z.object({ orderId: z.string().uuid() });
export const customerParams = z.object({ customerId: z.string().uuid() });
export const rangeQuery = z.object({ from: z.string().date().optional(), to: z.string().date().optional() });
