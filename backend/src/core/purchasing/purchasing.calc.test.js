import { describe, expect, it } from 'vitest';
import { lineAmounts, poTotals, receiveStatus, remainingQty } from './purchasing.calc.js';

describe('purchase order maths', () => {
  it('works out line total and GST in cents', () => {
    expect(lineAmounts({ quantity: 12, unitCostCents: 250, taxRate: 5 })).toEqual({ totalCents: 3000, taxCents: 150 });
    expect(lineAmounts({ quantity: 2.5, unitCostCents: 333, taxRate: 18 })).toEqual({ totalCents: 833, taxCents: 150 });
    expect(lineAmounts({ quantity: 1, unitCostCents: 999 })).toEqual({ totalCents: 999, taxCents: 0 });
  });
  it('totals a PO from its lines', () => {
    expect(poTotals([{ totalCents: 3000, taxCents: 150 }, { totalCents: 1000, taxCents: 180 }])).toEqual({ subtotalCents: 4000, taxCents: 330, totalCents: 4330 });
  });
  it('tracks what is still due and the PO receive status', () => {
    expect(remainingQty({ quantity: '10', receivedQty: '4.5' })).toBe(5.5);
    expect(remainingQty({ quantity: 10, receivedQty: 12 })).toBe(0);
    expect(receiveStatus([{ quantity: 10, receivedQty: 10 }, { quantity: 2, receivedQty: 2 }], 'ordered')).toBe('received');
    expect(receiveStatus([{ quantity: 10, receivedQty: 3 }, { quantity: 2, receivedQty: 0 }], 'ordered')).toBe('partial');
    expect(receiveStatus([{ quantity: 10, receivedQty: 0 }], 'ordered')).toBe('ordered');
  });
});
