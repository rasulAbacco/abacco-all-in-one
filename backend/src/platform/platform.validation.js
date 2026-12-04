import { z } from 'zod';
import { listQuery } from '../shared/utils/pagination.js';
import { BUSINESS_TYPES } from '../shared/config/businessTypes.js';
import { platformPasswordSchema } from './auth/platformAuth.routes.js';

const uuid = z.string().uuid();
const types = Object.keys(BUSINESS_TYPES);

export const accountsQuery = listQuery.extend({ status: z.enum(['ACTIVE', 'SUSPENDED', 'CLOSED']).optional() });
export const accountCreate = z.object({
  name: z.string().trim().min(2).max(120), ownerName: z.string().trim().min(2).max(120), ownerEmail: z.string().trim().toLowerCase().email(), phone: z.string().max(30).optional(),
  businessType: z.enum(types), businessName: z.string().trim().min(2).max(120), country: z.string().length(2).default('US'), currency: z.string().length(3).default('USD'),
  timezone: z.string().max(60).default('America/New_York'), planKey: z.string().max(40).default('trial'), notes: z.string().max(2000).optional(),
});
export const accountUpdate = z.object({ name: z.string().trim().min(2).max(120).optional(), email: z.string().email().optional(), phone: z.string().max(30).nullable().optional(), notes: z.string().max(2000).nullable().optional() });
export const accountStatus = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'CLOSED']), reason: z.string().trim().min(3).max(300) });
export const businessesQuery = listQuery.extend({ type: z.enum(types).optional(), engine: z.enum(['food', 'retail', 'health', 'special']).optional(), status: z.string().max(20).optional() });
export const businessUpdate = z.object({ name: z.string().trim().min(2).max(120).optional(), status: z.enum(['active', 'inactive']).optional(), isActive: z.boolean().optional() });
export const moduleSet = z.object({ enabled: z.boolean() });

export const platformUpdate = z.object({ isEnabled: z.boolean().optional(), isAvailable: z.boolean().optional(), settings: z.record(z.any()).optional() });
export const engineUpdate = z.object({ isEnabled: z.boolean().optional(), settings: z.record(z.any()).optional() });
const planFields = {
  name: z.string().trim().min(2).max(80), description: z.string().max(500).nullable().optional(), engines: z.array(z.enum(['food', 'retail', 'health', 'special'])).default([]),
  businessTypes: z.array(z.enum(types)).default([]), monthlyPriceCents: z.number().int().min(0), yearlyPriceCents: z.number().int().min(0), currency: z.string().length(3).default('USD'),
  trialDays: z.number().int().min(0).max(90).default(14), isTrial: z.boolean().default(false), modules: z.array(z.string().max(40)).min(1), maxUsers: z.number().int().min(1).max(10000),
  maxBranches: z.number().int().min(1).max(1000), maxDevices: z.number().int().min(1).max(10000), maxStorageMb: z.number().int().min(10).max(1e7), visibility: z.enum(['public', 'private']).default('public'), sortOrder: z.number().int().default(0),
};
export const planCreate = z.object({ key: z.string().regex(/^[a-z0-9-]{2,40}$/), ...planFields });
export const planUpdate = z.object(planFields).partial().extend({ isArchived: z.boolean().optional() });

export const subsQuery = listQuery.extend({ status: z.enum(['TRIAL', 'ACTIVE', 'GRACE', 'LIMITED', 'SUSPENDED', 'CANCELLED']).optional(), planId: uuid.optional(), expiringDays: z.coerce.number().int().min(1).max(365).optional() });
export const changePlan = z.object({ planKey: z.string().max(40), interval: z.enum(['MONTHLY', 'YEARLY']).optional(), priceCents: z.number().int().min(0).optional() });
export const extend = z.object({ days: z.number().int().min(1).max(365), reason: z.string().trim().min(3).max(300) });
export const recordPayment = z.object({ amountCents: z.number().int().min(0).max(1e9), method: z.enum(['manual', 'bank_transfer', 'card', 'upi', 'cash', 'stripe']).default('manual'), reference: z.string().max(80).optional(), months: z.number().int().min(1).max(36).optional(), couponCode: z.string().max(40).optional() });
export const subStatus = z.object({ status: z.enum(['ACTIVE', 'GRACE', 'LIMITED', 'SUSPENDED', 'CANCELLED']), reason: z.string().trim().min(3).max(300), limitedMode: z.enum(['sell_only', 'read_only']).optional() });
export const overrides = z.object({ moduleOverrides: z.record(z.boolean()).optional(), limitOverrides: z.record(z.number().int().min(0)).optional(), addons: z.array(z.string().max(40)).optional() });
export const invoicesQuery = listQuery.extend({ accountId: uuid.optional() });
export const couponBody = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,30}$/), percentOff: z.number().int().min(1).max(100).nullable().optional(), amountOffCents: z.number().int().min(1).nullable().optional(), validUntil: z.string().datetime().nullable().optional(), maxRedemptions: z.number().int().min(1).nullable().optional(), isActive: z.boolean().default(true) }).refine((c) => c.percentOff || c.amountOffCents, { message: 'Give a percent or an amount off' });
export const couponUpdate = z.object({ isActive: z.boolean().optional(), maxRedemptions: z.number().int().min(1).nullable().optional() });

const ROLES = ['SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'FINANCE', 'VIEWER'];
export const adminCreate = z.object({ email: z.string().trim().toLowerCase().email(), name: z.string().trim().min(2).max(80), role: z.enum(ROLES), permissions: z.array(z.string().max(40)).default([]), password: platformPasswordSchema });
export const adminUpdate = z.object({ name: z.string().trim().min(2).max(80).optional(), role: z.enum(ROLES).optional(), permissions: z.array(z.string().max(40)).optional(), isActive: z.boolean().optional(), unlock: z.boolean().optional(), resetMfa: z.boolean().optional() });
export const adminPassword = z.object({ password: platformPasswordSchema });

export const announcementBody = z.object({ title: z.string().trim().min(2).max(120), body: z.string().trim().min(2).max(4000), level: z.enum(['info', 'warning', 'critical']).default('info'), audience: z.object({ engines: z.array(z.string()).optional(), businessTypes: z.array(z.string()).optional(), accountIds: z.array(uuid).optional() }).default({}), startsAt: z.string().datetime().optional(), endsAt: z.string().datetime().nullable().optional(), isActive: z.boolean().default(true) });
export const ticketsQuery = listQuery.extend({ status: z.string().max(30).optional(), priority: z.string().max(20).optional(), accountId: uuid.optional() });
export const ticketReply = z.object({ body: z.string().trim().min(1).max(5000), status: z.enum(['open', 'pending_customer', 'pending_abacco', 'resolved', 'closed']).optional() });
export const ticketUpdate = z.object({ status: z.enum(['open', 'pending_customer', 'pending_abacco', 'resolved', 'closed']).optional(), priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(), assignedToId: uuid.nullable().optional() });

export const auditQuery = listQuery.extend({ action: z.string().max(60).optional(), accountId: uuid.optional(), adminId: uuid.optional(), businessId: uuid.optional(), from: z.string().optional(), to: z.string().optional() });
export const daysQuery = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) });
export const jobsQuery = listQuery.extend({ status: z.string().max(20).optional(), queue: z.string().max(40).optional(), code: z.string().max(60).optional() });
export const maintenanceBody = z.object({ enabled: z.boolean(), message: z.string().max(300).optional(), until: z.string().datetime().optional() });
export const flagBody = z.object({ description: z.string().max(300).optional(), isEnabled: z.boolean(), rules: z.record(z.any()).default({}) });
export const integrationBody = z.object({ status: z.enum(['manual', 'available', 'beta', 'disabled']).optional(), config: z.record(z.any()).optional() });
export const settingBody = z.object({ value: z.any() });
export const impersonateBody = z.object({ accountId: uuid, userId: uuid.optional(), businessId: uuid.optional(), reason: z.string().trim().min(10, 'Explain why (at least 10 characters).').max(300), minutes: z.number().int().min(5).max(60).default(30) });
