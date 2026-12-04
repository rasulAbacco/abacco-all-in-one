import { describe, expect, it } from 'vitest';
import { costTone, previewCost } from './cost.js';

describe('recipe cost preview', () => {
  it('applies waste and yield', () => {
    const r = previewCost([{ quantity: 0.2, wastePercent: 10, unitCostCents: 1000 }, { quantity: 2, unitCostCents: 50 }], 2, 1200);
    expect(r.batchCostCents).toBe(220 + 100);
    expect(r.portionCostCents).toBe(160);
    expect(r.foodCostPercent).toBe(13.33);
    expect(r.marginCents).toBe(1040);
  });
  it('handles no price', () => { expect(previewCost([], 1, 0).foodCostPercent).toBeNull(); });
  it('tones', () => { expect(costTone(25)).toBe('green'); expect(costTone(35)).toBe('amber'); expect(costTone(45)).toBe('red'); });
});
