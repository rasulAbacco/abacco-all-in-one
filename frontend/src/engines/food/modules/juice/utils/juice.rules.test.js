import { describe, expect, it } from 'vitest';
import { comboPriceRange, comboSaving, daysLeft, formatQty, freshness, produceOf, slotGroupNames, useByFrom, wastePercent } from './juice.rules.js';

describe('juice rules', () => {
  it('use-by from shelf life, days left and freshness', () => {
    expect(useByFrom('2026-12-09', 5)).toBe('2026-12-14');
    expect(useByFrom('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysLeft('2026-12-08', '2026-12-09')).toBe(-1);
    expect(daysLeft(null, '2026-12-09')).toBe(null);
    expect([-1, 0, 1, 2, 3, null].map(freshness)).toEqual(['EXPIRED', 'TODAY', 'SOON', 'SOON', 'FRESH', 'NONE']);
  });
  it('produce settings, grams below 1 kg, waste %', () => {
    expect(produceOf({ attributes: { produce: { shelfLifeDays: 7 } } })).toEqual({ shelfLifeDays: 7 });
    expect(produceOf({ attributes: {} })).toBe(null);
    expect(formatQty(0.25)).toBe('250 g');
    expect(formatQty(1.5)).toBe('1.5 kg');
    expect(formatQty(12, 'each')).toBe('12');
    expect(wastePercent(1, 9)).toBe(10);
    expect(wastePercent(0, 0)).toBe(0);
  });
  it('combo slots: one group per pick, price range and saving', () => {
    expect(slotGroupNames({ label: 'Juice', count: 2 })).toEqual(['Juice 1', 'Juice 2']);
    expect(slotGroupNames({ label: 'Snack', count: 1 })).toEqual(['Snack']);
    const slots = [{ count: 2, options: [{ p: 650 }, { p: 750 }] }, { count: 1, optional: true, options: [{ p: 300 }] }];
    expect(comboPriceRange(slots, (o) => o.p)).toEqual({ lowCents: 1300, highCents: 1800 });
    expect(comboSaving(1500, [650, 750, 300])).toEqual({ regularCents: 1700, savingCents: 200 });
    expect(comboSaving(2000, [650]).savingCents).toBe(0);
  });
});
