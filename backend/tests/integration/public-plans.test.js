import { describe, expect, it } from 'vitest';
import { api } from '../helpers/api.js';

describe('public plan list (marketing pricing page)', () => {
  it('is readable without signing in and only shows public plans with visitor-safe fields', async () => {
    const res = await api().get('/api/v1/public/plans');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    const keys = res.body.data.map((p) => p.key);
    expect(keys).toContain('food-starter');
    expect(keys).not.toContain('hospital'); // visibility: custom
    for (const p of res.body.data) {
      expect(p).not.toHaveProperty('id');
      expect(p).not.toHaveProperty('stripePriceId');
      expect(typeof p.monthlyPriceCents).toBe('number');
    }
  });
  it('does not open the signed-in plan route', async () => {
    const res = await api().get('/api/v1/subscriptions/plans');
    expect(res.status).toBe(401);
  });
});
