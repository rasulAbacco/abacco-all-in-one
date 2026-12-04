import { z } from 'zod';
import { PROMOTION_TYPES } from '../../shared/pricing/promotions.js';

const uuid = z.string().uuid();
const when = z.string().datetime({ offset: true }).nullable().optional();

const promotionFields = {
  name: z.string().trim().min(2).max(80),
  type: z.enum(PROMOTION_TYPES),
  productIds: z.array(uuid).max(500).default([]),
  categoryIds: z.array(uuid).max(100).default([]),
  buyQty: z.number().int().min(1).max(99).default(1),
  getQty: z.number().int().min(0).max(99).default(0),
  percentOff: z.number().min(0).max(100).nullable().optional(),
  priceCents: z.number().int().min(0).max(1e9).nullable().optional(),
  startsAt: when, endsAt: when, isActive: z.boolean().default(true),
};
/** Each type needs its own numbers: sale price or %, buy/get, N for $P. */
const checkPromotion = (p, c) => {
  if (!p.productIds?.length && !p.categoryIds?.length) c.addIssue({ code: 'custom', path: ['productIds'], message: 'Choose at least one item or category.' });
  if ((p.type === 'TPR' || p.type === 'MEMBER') && p.priceCents == null && p.percentOff == null) c.addIssue({ code: 'custom', path: ['priceCents'], message: 'Enter a sale price or a percent off.' });
  if (p.type === 'BOGO' && (!p.getQty || p.getQty < 1)) c.addIssue({ code: 'custom', path: ['getQty'], message: 'Enter how many they get.' });
  if (p.type === 'MIX_MATCH' && (p.buyQty < 2 || p.priceCents == null)) c.addIssue({ code: 'custom', path: ['priceCents'], message: 'Mix & match needs at least 2 items and a price for them together.' });
  if (p.startsAt && p.endsAt && new Date(p.endsAt) <= new Date(p.startsAt)) c.addIssue({ code: 'custom', path: ['endsAt'], message: 'The end must be after the start.' });
};
export const promotionBody = z.object(promotionFields).superRefine(checkPromotion);
export const promotionUpdate = z.object(promotionFields).partial().extend({ isActive: z.boolean().optional() });
export const promotionListQuery = z.object({ status: z.enum(['live', 'scheduled', 'ended', 'off', 'all']).default('all') });

export const couponBody = z.object({
  code: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_-]+$/, 'Letters, digits, - and _ only').transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(80),
  type: z.enum(['PERCENT', 'FLAT']),
  value: z.number().positive().max(1e9),
  minSpendCents: z.number().int().min(0).max(1e10).default(0),
  startsAt: when, endsAt: when,
  maxUses: z.number().int().min(1).max(1e7).nullable().optional(),
  isActive: z.boolean().default(true),
}).refine((c) => c.type !== 'PERCENT' || c.value <= 100, { path: ['value'], message: 'A percent cannot be over 100.' });
export const couponUpdate = z.object({ name: z.string().trim().min(2).max(80).optional(), isActive: z.boolean().optional(), endsAt: when, maxUses: z.number().int().min(1).nullable().optional() });
export const couponCheckQuery = z.object({ code: z.string().trim().min(1).max(30), subtotalCents: z.coerce.number().int().min(0).optional() });
