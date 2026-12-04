import { describe, expect, it } from 'vitest';
import { applyPromotions, describePromotion, isPromotionLive } from '../../src/shared/pricing/promotions.js';
import { computeBill } from '../../src/shared/pricing/pricing.js';

const P = (o) => ({ id: o.id || o.type, name: o.name || o.type, isActive: true, productIds: [], categoryIds: [], buyQty: 1, getQty: 0, percentOff: null, priceCents: null, ...o });

describe('promotions engine', () => {
  it('TPR: sale price per unit, and percent off', () => {
    const r = applyPromotions([{ productId: 'a', quantity: 3, unitPriceCents: 299 }, { productId: 'b', quantity: 1, unitPriceCents: 1000 }],
      [P({ type: 'TPR', productIds: ['a'], priceCents: 249 }), P({ id: 'p2', type: 'TPR', productIds: ['b'], percentOff: 25 })]);
    expect(r.lineDiscountCents).toEqual([150, 250]);
    expect(r.totalCents).toBe(400);
  });

  it('TPR by category; the lowest price wins; never raises a price', () => {
    const r = applyPromotions([{ productId: 'a', categoryId: 'dairy', quantity: 1, unitPriceCents: 400 }],
      [P({ type: 'TPR', categoryIds: ['dairy'], percentOff: 10 }), P({ id: 'x', type: 'TPR', productIds: ['a'], priceCents: 350 }), P({ id: 'up', type: 'TPR', productIds: ['a'], priceCents: 999 })]);
    expect(r.lineDiscountCents).toEqual([50]);
    expect(r.applied.map((a) => a.id)).toEqual(['x']);
  });

  it('MEMBER price only with a customer on the bill', () => {
    const promos = [P({ type: 'MEMBER', productIds: ['a'], priceCents: 300 })];
    const line = [{ productId: 'a', quantity: 2, unitPriceCents: 400 }];
    expect(applyPromotions(line, promos).totalCents).toBe(0);
    expect(applyPromotions(line, promos, { member: true }).totalCents).toBe(200);
  });

  it('BOGO: buy 1 get 1 free across lines; the cheaper unit is free; odd unit pays', () => {
    const r = applyPromotions([{ productId: 'a', quantity: 2, unitPriceCents: 500 }, { productId: 'b', quantity: 1, unitPriceCents: 300 }],
      [P({ type: 'BOGO', productIds: ['a', 'b'], buyQty: 1, getQty: 1, percentOff: 100 })]);
    // units 500, 500, 300 → one group (500 + 500): one 500 free; the 300 is left over
    expect(r.lineDiscountCents).toEqual([500, 0]);
    const r2 = applyPromotions([{ productId: 'a', quantity: 4, unitPriceCents: 500 }], [P({ type: 'BOGO', productIds: ['a'], buyQty: 1, getQty: 1, percentOff: 50 })]);
    expect(r2.lineDiscountCents).toEqual([500]); // two groups, 50% off one unit each
  });

  it('MIX_MATCH: 3 for $5 over different items; leftover units pay full price', () => {
    const r = applyPromotions([{ productId: 'a', quantity: 2, unitPriceCents: 199 }, { productId: 'b', quantity: 2, unitPriceCents: 249 }],
      [P({ type: 'MIX_MATCH', productIds: ['a', 'b'], buyQty: 3, priceCents: 500 })]);
    // units 249, 249, 199, 199 → group (249 + 249 + 199 = 697) for 500 saves 197; one 199 left
    expect(r.totalCents).toBe(197);
    expect(r.lineDiscountCents.reduce((a, b) => a + b, 0)).toBe(197);
    expect(r.applied[0].label).toBe('3 for 5.00');
  });

  it('a mix & match that would cost more than the items is ignored', () => {
    expect(applyPromotions([{ productId: 'a', quantity: 3, unitPriceCents: 100 }], [P({ type: 'MIX_MATCH', productIds: ['a'], buyQty: 3, priceCents: 500 })]).totalCents).toBe(0);
  });

  it('quantity deals work on the sale price, and each unit is used once (best deal first)', () => {
    const r = applyPromotions([{ productId: 'a', quantity: 2, unitPriceCents: 500 }], [
      P({ type: 'TPR', productIds: ['a'], priceCents: 400 }),
      P({ id: 'bogo', type: 'BOGO', productIds: ['a'], buyQty: 1, getQty: 1, percentOff: 100 }),
      P({ id: 'mm', type: 'MIX_MATCH', productIds: ['a'], buyQty: 2, priceCents: 700 }),
    ]);
    // TPR 2 × 100 = 200, then BOGO on 400 + 400 saves 400 (beats 2 for 7.00 saving 100)
    expect(r.totalCents).toBe(600);
    expect(r.applied.map((a) => a.id).sort()).toEqual(['TPR', 'bogo']);
  });

  it('weighed items take price promotions only', () => {
    const r = applyPromotions([{ productId: 'ban', quantity: 1.5, unitPriceCents: 69, soldByWeight: true }],
      [P({ type: 'TPR', productIds: ['ban'], priceCents: 49 }), P({ id: 'b', type: 'BOGO', productIds: ['ban'], buyQty: 1, getQty: 1, percentOff: 100 })]);
    expect(r.lineDiscountCents).toEqual([30]);
  });

  it('date window and inactive flag', () => {
    const p = P({ type: 'TPR', productIds: ['a'], priceCents: 1, startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-08T00:00:00Z' });
    expect(isPromotionLive(p, '2026-11-30T23:59:59Z')).toBe(false);
    expect(isPromotionLive(p, '2026-12-01T00:00:00Z')).toBe(true);
    expect(isPromotionLive(p, '2026-12-08T00:00:00Z')).toBe(false);
    expect(isPromotionLive({ ...p, isActive: false }, '2026-12-02T00:00:00Z')).toBe(false);
  });

  it('labels', () => {
    expect(describePromotion(P({ type: 'BOGO', buyQty: 1, getQty: 1, percentOff: 100 }))).toBe('Buy 1 get 1 free');
    expect(describePromotion(P({ type: 'BOGO', buyQty: 2, getQty: 1, percentOff: 50 }))).toBe('Buy 2 get 1 50% off');
    expect(describePromotion(P({ type: 'TPR', priceCents: 249 }))).toBe('Sale 2.49');
    expect(describePromotion(P({ type: 'MEMBER', percentOff: 10 }))).toBe('Member 10% off');
  });

  it('computeBill takes the promotion saving before the bill discount and tax', () => {
    const bill = computeBill({ lines: [{ quantity: 2, unitPriceCents: 500, promoDiscountCents: 500, taxRates: [{ code: 'ST', rate: 10 }] }], billDiscount: { type: 'percent', value: 10 } });
    expect(bill.lineDiscountCents).toBe(500);
    expect(bill.promoDiscountCents).toBe(500);
    expect(bill.billDiscountCents).toBe(50);
    expect(bill.taxCents).toBe(45);
    expect(bill.totalCents).toBe(495);
    // a promotion bigger than the line is capped at the line
    expect(computeBill({ lines: [{ quantity: 1, unitPriceCents: 300, promoDiscountCents: 900 }] }).totalCents).toBe(0);
  });
});
