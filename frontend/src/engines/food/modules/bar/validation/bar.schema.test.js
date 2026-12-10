import { describe, expect, it } from 'vitest';
import { containerSchema, happyHourSchema, toContainerBody, toHappyHourBody } from './bar.schema.js';

describe('bar forms', () => {
  it('happy hour: needs days, valid times, targets; % at most 100; prices sent in cents', () => {
    const ok = happyHourSchema.safeParse({ name: 'Weekday', days: [1, 2], startTime: '16:00', endTime: '19:00', kind: 'FIXED', value: '5', categoryIds: ['c'] });
    expect(ok.success).toBe(true);
    expect(toHappyHourBody(ok.data).value).toBe(500);
    const bad = happyHourSchema.safeParse({ name: 'x', days: [], startTime: '4pm', endTime: '19:00', kind: 'PERCENT', value: 150, categoryIds: [] });
    expect(bad.success).toBe(false);
    const paths = bad.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['days', 'startTime']));
  });
  it('container: pours fit the container; body in cents with pour sizes', () => {
    const v = containerSchema.parse({ name: 'Gin', container: 'bottle', sizeMl: 700, cost: '21', openingContainers: 2, pours: [{ name: 'Single', ml: 25, price: '7.5' }] });
    expect(toContainerBody(v)).toMatchObject({ costPerContainerCents: 2100, openingContainers: 2, pours: { sizes: [{ name: 'Single', ml: 25, priceCents: 750 }] } });
    expect(containerSchema.safeParse({ name: 'Gin', container: 'bottle', sizeMl: 700, cost: 21, pours: [{ name: 'Huge', ml: 800, price: 1 }] }).success).toBe(false);
  });
});
