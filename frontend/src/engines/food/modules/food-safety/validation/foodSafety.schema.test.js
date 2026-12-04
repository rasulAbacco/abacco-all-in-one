import { describe, expect, it } from 'vitest';
import { inRange, safetySchema } from './foodSafety.schema.js';

describe('food safety form', () => {
  const ranges = { fridge: [33, 41] };
  it('checks the safe range', () => { expect(inRange(ranges, 'fridge', 38)).toBe(true); expect(inRange(ranges, 'fridge', 45)).toBe(false); expect(inRange(ranges, 'cleaning', 1)).toBe(true); });
  it('requires a corrective action on a manual fail', () => {
    expect(safetySchema.safeParse({ kind: 'cleaning', subject: 'Prep bench', reading: '', result: 'fail' }).success).toBe(false);
    expect(safetySchema.safeParse({ kind: 'cleaning', subject: 'Prep bench', reading: '', result: 'fail', correctiveAction: 'Re-sanitised' }).success).toBe(true);
  });
});
