import { z } from 'zod';

export const addBusinessSchema = z.object({
  type: z.string().min(1, 'Choose a platform.'),
  planKey: z.string().min(1, 'Choose a plan.'),
  interval: z.enum(['MONTHLY', 'YEARLY']),
  name: z.string().trim().min(2, 'At least 2 characters.').max(120, 'At most 120 characters.'),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email.')]).optional(),
  phone: z.string().trim().max(30, 'At most 30 characters.').optional(),
  timezone: z.string().max(60).optional(),
  // Start with the platform's sample menu / products (on by default).
  sampleData: z.boolean().optional(),
});

/** API body: drop empty optional fields; the free trial is not a plan to buy. */
export function toCreateBody(values) {
  const body = { type: values.type, name: values.name.trim() };
  if (values.email) body.email = values.email.trim();
  if (values.phone) body.phone = values.phone.trim();
  if (values.timezone) body.timezone = values.timezone;
  if (values.planKey && values.planKey !== 'trial') { body.planKey = values.planKey; body.interval = values.interval; }
  if (values.sampleData === false) body.sampleData = false;
  return body;
}
