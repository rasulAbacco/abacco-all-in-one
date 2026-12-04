import { describe, expect, it } from 'vitest';
import { lineKey, missingChoices, offersFor, previewBasket, unitPrice } from './cart.js';

const burger = {
  id: 'b', categoryId: 'mains', priceCents: 900, taxRates: [{ code: 'VAT', rate: 10 }],
  variants: [{ id: 'v-l', name: 'Large', priceCents: 1100 }],
  modifierGroups: [{ id: 'g', name: 'Cheese', minSelect: 1, maxSelect: 1, modifiers: [{ id: 'm1', name: 'Cheddar', priceCents: 100 }, { id: 'm2', name: 'None', priceCents: 0 }] }],
};
const fries = { id: 'f', categoryId: 'sides', priceCents: 400, taxRates: [], variants: [], modifierGroups: [] };

describe('self-order basket', () => {
  it('groups the same item with the same options and note', () => {
    expect(lineKey({ productId: 'b', modifierIds: ['m2', 'm1'] })).toBe(lineKey({ productId: 'b', modifierIds: ['m1', 'm2'] }));
    expect(lineKey({ productId: 'b', notes: 'no onion' })).not.toBe(lineKey({ productId: 'b' }));
  });

  it('prices size and options, and finds required choices', () => {
    expect(unitPrice(burger, 'v-l', ['m1'])).toMatchObject({ unitPriceCents: 1100, modifiersCents: 100 });
    expect(missingChoices(burger, []).map((g) => g.name)).toEqual(['Cheese']);
    expect(missingChoices(burger, ['m2'])).toEqual([]);
  });

  it('previews offers, tax and dine-in service charge like the server', () => {
    const byId = new Map([[burger.id, burger], [fries.id, fries]]);
    const bogo = { id: 'o', name: 'Fries BOGO', type: 'BOGO', isActive: true, productIds: ['f'], categoryIds: [], buyQty: 1, getQty: 1, percentOff: 100 };
    const lines = [{ productId: 'f', quantity: 2, unitPriceCents: 400, modifiersCents: 0 }, { productId: 'b', quantity: 1, unitPriceCents: 900, modifiersCents: 100 }];
    const take = previewBasket(lines, byId, [bogo], { orderType: 'TAKEAWAY', serviceChargeRate: 10 });
    expect(take.savingsCents).toBe(400);
    expect(take.subtotalCents).toBe(1800);
    expect(take.taxCents).toBe(100);
    expect(take.totalCents).toBe(1500);
    expect(take.itemCount).toBe(3);
    expect(previewBasket(lines, byId, [bogo], { orderType: 'DINE_IN', serviceChargeRate: 10 }).serviceChargeCents).toBeGreaterThan(0);
    expect(offersFor(fries, [bogo])).toHaveLength(1);
    expect(offersFor(burger, [bogo])).toHaveLength(0);
  });
});
