import { describe, expect, it } from 'vitest';
import { addBusinessSchema, toCreateBody } from './addBusiness.schema.js';

describe('add business form', () => {
  const base = { type: 'SUPERMARKET', planKey: 'retail-pro', interval: 'YEARLY', name: '  Corner Mart ', email: '', phone: '', timezone: 'America/New_York' };
  it('validates required fields', () => {
    expect(addBusinessSchema.safeParse(base).success).toBe(true);
    expect(addBusinessSchema.safeParse({ ...base, type: '' }).success).toBe(false);
    expect(addBusinessSchema.safeParse({ ...base, name: 'A' }).success).toBe(false);
    expect(addBusinessSchema.safeParse({ ...base, email: 'nope' }).success).toBe(false);
  });
  it('builds the API body: trims, drops empties, sends the paid plan only', () => {
    expect(toCreateBody(base)).toEqual({ type: 'SUPERMARKET', name: 'Corner Mart', timezone: 'America/New_York', planKey: 'retail-pro', interval: 'YEARLY' });
    expect(toCreateBody({ ...base, planKey: 'trial' })).toEqual({ type: 'SUPERMARKET', name: 'Corner Mart', timezone: 'America/New_York' });
    expect(toCreateBody({ ...base, planKey: 'trial', sampleData: true })).not.toHaveProperty('sampleData');
    expect(toCreateBody({ ...base, planKey: 'trial', sampleData: false })).toMatchObject({ sampleData: false });
  });
});
