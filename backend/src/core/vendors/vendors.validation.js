import { z } from 'zod';
import { listQuery } from '../../shared/utils/pagination.js';

const opt = (max) => z.string().trim().max(max).nullable().optional();
export const supplierBody = z.object({
  name: z.string().trim().min(1, 'Enter the supplier name').max(120),
  contactName: opt(80),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]).nullable().optional(),
  phone: opt(30), address: opt(300), taxId: opt(40), paymentTerms: opt(60), notes: opt(1000),
  isActive: z.boolean().default(true),
});
export const supplierUpdate = supplierBody.partial().extend({ isActive: z.boolean().optional() });
export const supplierListQuery = listQuery.extend({ active: z.enum(['true', 'false']).transform((v) => v === 'true').optional() });
