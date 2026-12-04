import { z } from 'zod';

const opt = (max, msg) => z.string().trim().max(max, msg || `Keep it under ${max} characters`).optional().default('');

export const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Enter the supplier name').max(120),
  contactName: opt(80),
  phone: z.string().trim().max(30).regex(/^[+\d\s()-]*$/, 'Use digits, spaces, + ( ) or -').optional().default(''),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]).optional().default(''),
  address: opt(300),
  taxId: opt(40),
  paymentTerms: opt(60),
  notes: opt(1000),
  isActive: z.boolean().default(true),
});

export const SUPPLIER_DEFAULTS = { name: '', contactName: '', phone: '', email: '', address: '', taxId: '', paymentTerms: '', notes: '', isActive: true };

/** Supplier record → form values (nulls become empty strings). */
export const toSupplierForm = (s) => Object.fromEntries(Object.entries(SUPPLIER_DEFAULTS).map(([k, d]) => [k, s?.[k] ?? d]));

/** Form values → API body: blank optional fields are sent as null so they clear. */
export const toSupplierBody = (v) => Object.fromEntries(Object.entries(v).map(([k, val]) => [k, typeof val === 'string' && k !== 'name' && val.trim() === '' ? null : typeof val === 'string' ? val.trim() : val]));
