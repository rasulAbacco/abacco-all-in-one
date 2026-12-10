import { z } from 'zod';
import { BUSINESS_TYPE_KEYS } from '../../shared/config/businessTypes.js';

const address = z.object({ line1: z.string().max(120).optional(), line2: z.string().max(120).optional(), city: z.string().max(80).optional(), state: z.string().max(40).optional(), zip: z.string().max(20).optional(), country: z.string().max(2).optional() }).partial();

export const createBusinessBody = z.object({
  type: z.enum(BUSINESS_TYPE_KEYS), name: z.string().trim().min(2).max(120),
  timezone: z.string().max(60).optional(), currency: z.string().length(3).optional(), email: z.string().email().optional(), phone: z.string().max(30).optional(), address: address.optional(),
  // Plan the owner intends to buy. The business always starts on the free trial; checkout follows.
  planKey: z.string().trim().min(1).max(60).optional(), interval: z.enum(['MONTHLY', 'YEARLY']).optional(),
  // Start with the platform's sample menu / product list (50+ items). Default on; the owner can untick it.
  sampleData: z.boolean().optional(),
});
export const updateBusinessBody = z.object({
  name: z.string().trim().min(2).max(120), legalName: z.string().max(160).nullable(), email: z.string().email().nullable(), phone: z.string().max(30).nullable(),
  address, timezone: z.string().max(60), taxId: z.string().max(40).nullable(), logoUrl: z.string().url().nullable(),
}).partial();
const loyaltySettings = z.object({ pointsPerUnit: z.number().min(0).max(100), pointValueCents: z.number().int().min(0).max(1000), minRedeemPoints: z.number().int().min(0).max(1e6).optional() }).strict();
export const updateSettingsBody = z.object({
  pricesIncludeTax: z.boolean(), defaultTaxGroupId: z.string().uuid().nullable(), serviceChargeRate: z.number().min(0).max(30),
  maxDiscountPercent: z.number().min(0).max(100), roundingIncrementCents: z.number().int().min(1).max(100),
  receiptHeader: z.string().max(500).nullable(), receiptFooter: z.string().max(500).nullable(),
  invoicePrefix: z.string().regex(/^[A-Z0-9]{1,8}$/), orderPrefix: z.string().regex(/^[A-Z0-9]{1,8}$/),
  unitSystem: z.enum(['imperial', 'metric']), theme: z.record(z.any()),
  // Free-form settings; known keys are checked (loyalty: points per 1.00 spent, value of one point in cents).
  data: z.record(z.any()).superRefine((d, c) => { if (d.loyalty !== undefined && !loyaltySettings.safeParse(d.loyalty).success) c.addIssue({ code: 'custom', path: ['loyalty'], message: 'Points per 1.00 must be 0-100 and point value 0-1000 cents.' }); }),
}).partial();
export const moduleToggleBody = z.object({ enabled: z.boolean() });
