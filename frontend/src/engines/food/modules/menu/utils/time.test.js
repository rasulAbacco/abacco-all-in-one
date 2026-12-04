import { describe, expect, it } from 'vitest';
import { describeDays, toHHMM, toMinutes } from './time.js';

describe('menu time helpers', () => {
  it('round-trips HH:MM', () => { expect(toMinutes('07:30')).toBe(450); expect(toHHMM(450)).toBe('07:30'); expect(toHHMM(0)).toBe('00:00'); });
  it('describes days', () => { expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe('Every day'); expect(describeDays([6, 0])).toBe('Sun, Sat'); });
});
