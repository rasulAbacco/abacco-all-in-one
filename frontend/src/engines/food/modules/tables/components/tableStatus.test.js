import { describe, expect, it } from 'vitest';
import { elapsedLabel, posTableState } from './tableStatus.js';

const order = (o = {}) => ({ id: 'o1', totalCents: 1000, paidCents: 0, items: 2, unsentItems: 0, ...o });

describe('posTableState', () => {
  it('free, reserved and cleaning tables', () => {
    expect(posTableState({ status: 'FREE', order: null })).toBe('blank');
    expect(posTableState({ status: 'RESERVED', order: null })).toBe('reserved');
    expect(posTableState({ status: 'CLEANING', order: null })).toBe('paid');
  });
  it('open bills: running until everything is sent, then running KOT', () => {
    expect(posTableState({ status: 'OCCUPIED', order: order({ items: 0 }) })).toBe('running');
    expect(posTableState({ status: 'OCCUPIED', order: order({ unsentItems: 1 }) })).toBe('running');
    expect(posTableState({ status: 'OCCUPIED', order: order() })).toBe('kot');
  });
  it('printed check and fully paid bill', () => {
    expect(posTableState({ status: 'BILL_REQUESTED', order: order() })).toBe('printed');
    expect(posTableState({ status: 'BILL_REQUESTED', order: order({ paidCents: 1000 }) })).toBe('paid');
  });
});

describe('elapsedLabel', () => {
  it('formats minutes and hours', () => {
    expect(elapsedLabel(null)).toBe('');
    expect(elapsedLabel(7)).toBe('7m');
    expect(elapsedLabel(65)).toBe('1h 05m');
    expect(elapsedLabel(3897)).toBe('64h 57m');
  });
});
