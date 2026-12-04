import { z } from 'zod';

export const discountSchema = z.object({
  type: z.enum(['percent', 'amount']),
  value: z.union([z.literal(''), z.coerce.number().min(0)]),
  reason: z.string().trim().max(200).optional(),
}).refine((v) => v.value === '' || v.type !== 'percent' || v.value <= 100, { path: ['value'], message: 'Percent must be 0–100.' });

export const emailSchema = z.object({ email: z.string().trim().email('Enter a valid email.') });

export const tipAdjustSchema = z.object({ tip: z.coerce.number().min(0, 'Tip cannot be negative.').max(100000), reason: z.string().trim().max(200).optional() });
