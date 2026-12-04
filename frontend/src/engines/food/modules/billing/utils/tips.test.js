import { describe, expect, it } from 'vitest';
import { allocateTip, tipFromPercent } from './tips.js';

describe('tips', () => {
  it('computes a percent tip', () => { expect(tipFromPercent(4999, 18)).toBe(900); });
  it('carves the tip from the card tender first', () => {
    const r = allocateTip([{ method: 'CASH', amountCents: 2000 }, { method: 'CARD', amountCents: 3500 }], 500);
    expect(r).toEqual([{ method: 'CASH', amountCents: 2000, tipCents: 0 }, { method: 'CARD', amountCents: 3000, tipCents: 500 }]);
  });
  it('keeps totals and positive amounts', () => {
    const r = allocateTip([{ method: 'CARD', amountCents: 300 }, { method: 'CASH', amountCents: 1000 }], 600);
    expect(r.reduce((a, t) => a + t.amountCents + t.tipCents, 0)).toBe(1300);
    expect(r.every((t) => t.amountCents > 0)).toBe(true);
    expect(r.reduce((a, t) => a + t.tipCents, 0)).toBe(600);
  });
  it('no tip leaves tenders unchanged', () => { expect(allocateTip([{ method: 'CASH', amountCents: 100 }], 0)).toEqual([{ method: 'CASH', amountCents: 100, tipCents: 0 }]); });
});
