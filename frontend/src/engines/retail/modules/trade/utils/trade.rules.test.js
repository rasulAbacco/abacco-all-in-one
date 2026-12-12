import { describe, expect, it } from 'vitest';
import { accountStanding, ageingBucket, fitsCredit, measureKind, measuredAmountCents, oldestUnpaidCharge, quoteStatus, tradeUnitPrice, validUntilFrom } from './trade.rules.js';

const day = (n) => new Date(Date.UTC(2026, 11, 10) + n * 86400000);

describe('hardware trade rules', () => {
  it('knows cut-to-length and by-weight units', () => {
    expect(measureKind('m')).toBe('length');
    expect(measureKind('KG')).toBe('weight');
    expect(measureKind('each')).toBeNull();
    expect(measuredAmountCents(2.5, 4500)).toBe(11250);
    expect(measuredAmountCents(0.333, 9500)).toBe(3164);
  });
  it('prices trade lines to the cent and caps the discount', () => {
    expect(tradeUnitPrice(4500, 10)).toBe(4050);
    expect(tradeUnitPrice(999, 12.5)).toBe(874);
    expect(tradeUnitPrice(1000, 90)).toBe(500);
  });
  it('settles the oldest charges first when finding the oldest unpaid one', () => {
    const rows = [{ amount: 1000, createdAt: day(-50) }, { amount: 500, createdAt: day(-20) }, { amount: -1200, createdAt: day(-5) }];
    expect(oldestUnpaidCharge(rows)).toEqual(day(-20));
    expect(oldestUnpaidCharge([...rows, { amount: -300, createdAt: day(-1) }])).toBeNull();
    // A payment before any charge is credit used by the next charge.
    expect(oldestUnpaidCharge([{ amount: -500, createdAt: day(-9) }, { amount: 400, createdAt: day(-8) }])).toBeNull();
  });
  it('works out standing: credit left, near / over limit, overdue by terms', () => {
    const now = day(0);
    expect(accountStanding({ balanceCents: 0, creditLimitCents: 0, now })).toMatchObject({ availableCents: null, status: 'ok', overdueDays: 0 });
    expect(accountStanding({ balanceCents: 8500, creditLimitCents: 10000, oldestUnpaidAt: day(-3), now })).toMatchObject({ availableCents: 1500, status: 'near_limit' });
    expect(accountStanding({ balanceCents: 12000, creditLimitCents: 10000, oldestUnpaidAt: day(-3), now })).toMatchObject({ availableCents: 0, status: 'over_limit' });
    expect(accountStanding({ balanceCents: 100, creditLimitCents: 10000, termsDays: 30, oldestUnpaidAt: day(-45), now })).toMatchObject({ status: 'overdue', overdueDays: 15 });
    expect(fitsCredit({ availableCents: null }, 1e9)).toBe(true);
    expect(fitsCredit({ availableCents: 500 }, 501)).toBe(false);
    expect([0, 1, 30, 31, 61, 91].map(ageingBucket)).toEqual(['current', 'd30', 'd30', 'd60', 'd90', 'd90plus']);
  });
  it('reads open quotes past their date as expired', () => {
    expect(quoteStatus({ status: 'sent', validUntil: '2026-12-09' }, day(0))).toBe('expired');
    expect(quoteStatus({ status: 'sent', validUntil: '2026-12-10' }, day(0))).toBe('sent');
    expect(quoteStatus({ status: 'converted', validUntil: '2026-01-01' }, day(0))).toBe('converted');
    expect(validUntilFrom(day(0), 15)).toBe('2026-12-25');
  });
});
