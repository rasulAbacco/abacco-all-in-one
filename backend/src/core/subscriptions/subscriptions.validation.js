import { z } from 'zod';

export const INTERVALS = ['MONTHLY', 'YEARLY'];
export const checkoutBody = z.object({
  planKey: z.string().trim().min(1).max(60),
  interval: z.enum(INTERVALS).default('MONTHLY'),
});
/** Stripe Checkout Session ids look like cs_test_… / cs_live_…. */
export const confirmBody = z.object({ sessionId: z.string().regex(/^cs_(test|live)_[A-Za-z0-9]{8,240}$/, 'Invalid checkout session id.') });
