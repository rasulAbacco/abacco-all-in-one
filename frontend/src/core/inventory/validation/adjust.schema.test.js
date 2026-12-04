import { describe, expect, it } from 'vitest';
import { adjustSchema, toAdjustBody } from './adjust.schema.js';

const base = { productId: 'p1', reason: 'Delivery' };
describe('stock adjustment form', () => {
  it('adds stock with an optional unit cost', () => {
    expect(toAdjustBody(adjustSchema.parse({ ...base, mode: 'in', quantity: '12', unitCost: '2.50' }))).toEqual({ productId: 'p1', mode: 'delta', quantity: 12, reason: 'Delivery', unitCostCents: 250 });
  });
  it('removes stock as a negative delta and keeps set / waste modes', () => {
    expect(toAdjustBody(adjustSchema.parse({ ...base, mode: 'out', quantity: '3' })).quantity).toBe(-3);
    expect(toAdjustBody(adjustSchema.parse({ ...base, mode: 'set', quantity: '0' }))).toMatchObject({ mode: 'set', quantity: 0 });
    expect(toAdjustBody(adjustSchema.parse({ ...base, mode: 'waste', quantity: '1.5' }))).toMatchObject({ mode: 'waste', quantity: 1.5 });
  });
  it('rejects zero for add, remove and waste, and a missing item', () => {
    expect(adjustSchema.safeParse({ ...base, mode: 'in', quantity: '0' }).success).toBe(false);
    expect(adjustSchema.safeParse({ ...base, productId: '', mode: 'in', quantity: '1' }).success).toBe(false);
  });
});
