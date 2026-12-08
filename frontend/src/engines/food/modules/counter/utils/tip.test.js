import { describe, expect, it } from 'vitest';
import { applyTip, tipChoices } from './tip.js';

describe('tip prompt', () => {
  it('offers rounded percentages of the bill', () => {
    expect(tipChoices(1999, [10, 15, 20])).toEqual([{ percent: 10, cents: 200 }, { percent: 15, cents: 300 }, { percent: 20, cents: 400 }]);
    expect(tipChoices(500, [0, 10])).toEqual([{ percent: 10, cents: 50 }]);
  });
  it('books the tip on the card tender', () => {
    expect(applyTip([{ method: 'CARD', amountCents: 1100 }], 100)).toEqual([{ method: 'CARD', amountCents: 1000, tipCents: 100 }]);
  });
  it('cash: the tip comes out of what was handed over, so change is still right', () => {
    // Bill 10.00 + tip 1.00, customer hands 20.00 → server applies 10.00, change 9.00, tip 1.00.
    expect(applyTip([{ method: 'CASH', amountCents: 2000 }], 100)).toEqual([{ method: 'CASH', amountCents: 1900, tenderedCents: 1900, tipCents: 100 }]);
  });
  it('split tender: prefers a card that can carry the tip', () => {
    const out = applyTip([{ method: 'CASH', amountCents: 500 }, { method: 'CARD', amountCents: 700 }], 200);
    expect(out).toEqual([{ method: 'CASH', amountCents: 500 }, { method: 'CARD', amountCents: 500, tipCents: 200 }]);
  });
  it('no tip leaves tenders alone; a tip nothing can carry is refused', () => {
    expect(applyTip([{ method: 'CARD', amountCents: 100 }], 0)).toEqual([{ method: 'CARD', amountCents: 100 }]);
    expect(() => applyTip([{ method: 'CARD', amountCents: 100 }], 100)).toThrow(/tip/);
  });
});
