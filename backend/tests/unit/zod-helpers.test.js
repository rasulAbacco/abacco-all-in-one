import { describe, expect, it } from 'vitest';
import { queryBool } from '../../src/shared/utils/zod.js';

describe('queryBool', () => {
  it('parses explicit values and rejects anything else', () => {
    expect(queryBool.parse('true')).toBe(true);
    expect(queryBool.parse('false')).toBe(false);
    expect(queryBool.parse('0')).toBe(false);
    expect(queryBool.safeParse('yes').success).toBe(false);
  });
});
