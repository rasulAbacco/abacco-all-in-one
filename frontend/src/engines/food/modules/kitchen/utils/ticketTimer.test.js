import { describe, expect, it } from 'vitest';
import { formatElapsed, timerTone } from './ticketTimer.js';

describe('KDS timer colours', () => {
  it('green → amber at the warning share of the target → red when late', () => {
    expect(timerTone(60, 600)).toBe('green');
    expect(timerTone(450, 600)).toBe('amber');
    expect(timerTone(600, 600)).toBe('red');
    expect(timerTone(300, 600, 50)).toBe('amber');
    expect(timerTone(999, 0)).toBe('green');
  });
  it('formats elapsed time as m:ss', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(65)).toBe('1:05');
    expect(formatElapsed(3600)).toBe('60:00');
  });
});
