import { describe, expect, it } from 'vitest';
import { linesWithReward, stampProgress, usualToDraft } from './stamps.js';

describe('stamp card helpers', () => {
  it('progress on the card and free drinks waiting', () => {
    expect(stampProgress(4, 9)).toEqual({ rewards: 0, onCard: 4, required: 9, toNext: 5 });
    expect(stampProgress(9, 9)).toEqual({ rewards: 1, onCard: 9, required: 9, toNext: 0 });
    expect(stampProgress(19, 9).rewards).toBe(2);
  });
  it('sends the free drink as a line index with the sale', () => {
    const draft = [{ productId: 'a', quantity: 2, modifierIds: [] }, { productId: 'b', variantId: 'v', quantity: 1, modifierIds: ['m'], reward: true }];
    expect(linesWithReward(draft)).toEqual({ lines: [{ productId: 'a', variantId: undefined, quantity: 2, modifierIds: [], notes: undefined }, { productId: 'b', variantId: 'v', quantity: 1, modifierIds: ['m'], notes: undefined }], stampReward: { lineIndex: 1 } });
    expect(linesWithReward([{ productId: 'a', quantity: 1, modifierIds: [] }]).stampReward).toBeUndefined();
  });
  it('the usual is rebuilt from today\'s menu, or skipped when something is gone', () => {
    const products = [{ id: 'p', name: 'Latte', variants: [{ id: 'v1', name: 'Large', priceCents: 550 }], modifierGroups: [{ modifiers: [{ id: 'oat', name: 'Oat milk', priceCents: 60 }] }] }];
    const ok = usualToDraft({ productId: 'p', variantId: 'v1', modifierIds: ['oat'], quantity: 1 }, products);
    expect(ok.variant.name).toBe('Large');
    expect(ok.modifiers.map((m) => m.name)).toEqual(['Oat milk']);
    expect(usualToDraft({ productId: 'p', variantId: 'gone', modifierIds: [] }, products)).toBeNull();
    expect(usualToDraft({ productId: 'p', modifierIds: ['gone'] }, products)).toBeNull();
    expect(usualToDraft({ productId: 'x', modifierIds: [] }, products)).toBeNull();
  });
});
