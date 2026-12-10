import { z } from 'zod';

export const orderParams = z.object({ orderId: z.string().uuid() });
