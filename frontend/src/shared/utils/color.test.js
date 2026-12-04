import { describe, expect, it } from 'vitest';
import { normalizeHex, solid, tint } from './color.js';

describe('category colours', () => {
  it('normalises hex colours', () => {
    expect(normalizeHex('#0ea5e9')).toBe('#0EA5E9');
    expect(normalizeHex('f00')).toBe('#FF0000');
    expect(normalizeHex('red')).toBeNull();
    expect(normalizeHex(null)).toBeNull();
  });
  it('tints with alpha and falls back to the brand green', () => {
    expect(tint('#0EA5E9', 0.1)).toBe('rgba(14, 165, 233, 0.1)');
    expect(tint('nope', 1)).toBe('rgba(63, 163, 77, 1)');
    expect(solid('')).toBe('#3FA34D');
  });
});
