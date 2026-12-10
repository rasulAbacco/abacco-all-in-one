import { describe, expect, it } from 'vitest';
import { limitUse, previewLinePrice, railTabs, roundLines, since } from './barTill.js';
import { bestHappyHour, countedMl, describeDays, describeHappyHour, describeStock, isHappyHourLive, pourMaths, splitContainers } from './bar.rules.js';

const beer = { productId: 'p1', categoryId: 'c-beer', priceCents: 700 };

describe('bar rules (shared with the server)', () => {
  // 2026-12-09 is a Wednesday (day 3). 21:30 UTC = 16:30 in New York.
  const at = (iso) => new Date(iso);
  it('happy hour windows: inside, outside, other day and overnight', () => {
    const r = { days: [3], startTime: '16:00', endTime: '19:00', isActive: true };
    expect(isHappyHourLive(r, at('2026-12-09T21:30:00Z'), 'America/New_York')).toBe(true);
    expect(isHappyHourLive(r, at('2026-12-10T00:00:00Z'), 'America/New_York')).toBe(false); // 19:00 is the end
    expect(isHappyHourLive({ ...r, days: [4] }, at('2026-12-09T21:30:00Z'), 'America/New_York')).toBe(false);
    expect(isHappyHourLive({ ...r, isActive: false }, at('2026-12-09T21:30:00Z'), 'America/New_York')).toBe(false);
    const late = { days: [3], startTime: '22:00', endTime: '01:00' };
    expect(isHappyHourLive(late, at('2026-12-10T05:30:00Z'), 'America/New_York')).toBe(true); // Thu 00:30 belongs to Wed
    expect(isHappyHourLive(late, at('2026-12-10T06:30:00Z'), 'America/New_York')).toBe(false);
  });
  it('prices: percent, amount off, fixed (never above the list price); lowest live rule wins', () => {
    const now = at('2026-12-09T21:30:00Z');
    const base = { days: [3], startTime: '16:00', endTime: '19:00' };
    const rules = [{ ...base, name: 'A', kind: 'PERCENT', value: 25, categoryIds: ['c-beer'] }, { ...base, name: 'B', kind: 'FIXED', value: 500, productIds: ['p1'] }, { ...base, name: 'C', kind: 'FIXED', value: 900, productIds: ['p1'] }];
    expect(bestHappyHour(rules, { ...beer, unitPriceCents: 700 }, now, 'America/New_York')).toMatchObject({ priceCents: 500, rule: { name: 'B' } });
    expect(bestHappyHour([{ ...base, kind: 'AMOUNT_OFF', value: 200, productIds: ['p1'] }], { ...beer, unitPriceCents: 700 }, now, 'America/New_York').priceCents).toBe(500);
    expect(bestHappyHour([rules[2]], { ...beer, unitPriceCents: 700 }, now, 'America/New_York')).toBeNull();
    expect(describeHappyHour({ ...base, days: [1, 2, 3, 4, 5], kind: 'PERCENT', value: 25 })).toBe('25% off · Mon–Fri 16:00–19:00');
    expect(describeDays([0, 6])).toBe('Weekends');
  });
  it('measures: containers, counts and pours', () => {
    expect(splitContainers(2.1, 700)).toEqual({ full: 3, partialMl: 0, ml: 2100 });
    expect(describeStock(47.728, 50000, 'keg')).toBe('47.7 l');
    expect(describeStock(1.05, 700, 'bottle')).toBe('1 bottle + 350 ml');
    expect(describeStock(0, 700)).toBe('Empty');
    expect(countedMl({ full: 1, partialTenths: 5 }, 700)).toBe(1050);
    expect(countedMl({ full: 2, partialMl: 900 }, 700)).toBe(2100); // the open bottle cannot hold more than its size
    expect(pourMaths(700, 25, 2100)).toEqual({ pours: 28, costCents: 75 });
  });
});

describe('bar till helpers', () => {
  it('previews a happy-hour price on a draft line, or the list price', () => {
    expect(previewLinePrice(beer, [{ name: 'Weekday', kind: 'PERCENT', value: 25, categoryIds: ['c-beer'] }])).toEqual({ priceCents: 525, regularCents: 700, note: 'Happy hour: Weekday' });
    expect(previewLinePrice(beer, [{ name: 'Wine', kind: 'PERCENT', value: 25, categoryIds: ['c-wine'] }])).toEqual({ priceCents: 700, regularCents: null, note: null });
  });
  it('tab limit use and tone', () => {
    expect(limitUse(2100, 3000)).toEqual({ percent: 70, over: false, tone: 'green' });
    expect(limitUse(2100, 3000, 1600)).toEqual({ percent: 123, over: true, tone: 'red' });
    expect(limitUse(2100, 0)).toBeNull();
  });
  it('rail: search by name or card, held tabs last, oldest first', () => {
    const tabs = [{ id: 1, name: 'Sam', status: 'HELD', openedAt: '2026-12-09T18:00:00Z' }, { id: 2, name: 'Alex', cardOnFile: '4242', status: 'OPEN', openedAt: '2026-12-09T19:00:00Z' }, { id: 3, name: 'Jo', status: 'OPEN', openedAt: '2026-12-09T17:00:00Z' }];
    expect(railTabs(tabs).map((t) => t.id)).toEqual([3, 2, 1]);
    expect(railTabs(tabs, '4242').map((t) => t.id)).toEqual([2]);
    expect(since('2026-12-09T18:00:00Z', new Date('2026-12-09T19:05:00Z').getTime())).toBe('1 h 05');
    expect(roundLines([{ productId: 'p', variantId: null, modifierIds: [], quantity: 2, notes: '' }])).toEqual([{ productId: 'p', variantId: undefined, modifierIds: [], quantity: 2, notes: undefined }]);
  });
});
