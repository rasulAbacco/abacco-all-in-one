import { z } from 'zod';
import { listQuery } from '../../shared/utils/pagination.js';

export const customerBody = z.object({
  name: z.string().trim().min(1).max(120), phone: z.string().trim().max(30).nullable().optional(), email: z.string().email().nullable().optional(), company: z.string().max(120).nullable().optional(),
  taxId: z.string().max(40).nullable().optional(), address: z.record(z.any()).default({}), birthday: z.string().date().nullable().optional(), tags: z.array(z.string().max(30)).max(20).default([]),
  allergies: z.array(z.string().max(30)).max(20).default([]), creditLimitCents: z.number().int().min(0).default(0), priceTier: z.string().max(20).nullable().optional(),
  marketingConsent: z.boolean().default(false), smsConsent: z.boolean().default(false), attributes: z.record(z.any()).default({}), code: z.string().max(30).nullable().optional(),
});
export const customerUpdate = customerBody.partial();
export const customerListQuery = listQuery.extend({ tag: z.string().max(30).optional() });
export const lookupQuery = z.object({ phone: z.string().trim().min(3).max(30) });
