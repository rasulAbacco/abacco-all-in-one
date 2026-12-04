import { z } from 'zod';
import { BUSINESS_TYPE_KEYS } from '../../shared/config/businessTypes.js';
import { password } from '../auth/auth.validation.js';

export const registerBody = z.object({
  accountName: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  password,
  phone: z.string().trim().max(30).optional(),
  country: z.string().length(2).default('US'),
  currency: z.string().length(3).default('USD'),
  timezone: z.string().max(60).default('America/New_York'),
  businessType: z.enum(BUSINESS_TYPE_KEYS),
  businessName: z.string().trim().min(2).max(120),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the Terms and Privacy Policy.' }) }),
  acceptBaa: z.boolean().optional(),
}).refine((d) => !['DENTAL_CLINIC', 'SKIN_CLINIC', 'GENERAL_CLINIC', 'HOSPITAL'].includes(d.businessType) || d.acceptBaa === true, { path: ['acceptBaa'], message: 'Healthcare businesses must accept the Business Associate Agreement.' });
