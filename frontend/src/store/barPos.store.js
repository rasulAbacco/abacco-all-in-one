import { create } from 'zustand';

const key = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const sameLine = (d, productId, variantId, modifierIds) => d.productId === productId && d.variantId === variantId && !d.notes && d.modifierIds.join() === modifierIds.join();

/**
 * Bar till (Pub & bar) local state: the tab on screen (or none = pay-now sale) and the round being rung up.
 * The round is local until "Send round" adds it to the tab on the server; the tab itself lives on the server.
 */
export const useBarPosStore = create((set) => ({
  tabId: null,
  draft: [],
  selectTab: (tabId) => set({ tabId, draft: [] }),
  addItem: (product, modifiers = [], variant = null, { quantity = 1 } = {}) => set((s) => {
    const variantId = variant?.id || null;
    const modifierIds = modifiers.map((m) => m.id);
    const same = s.draft.find((d) => sameLine(d, product.id, variantId, modifierIds));
    if (same) return { draft: s.draft.map((d) => (d === same ? { ...d, quantity: d.quantity + quantity } : d)) };
    return {
      draft: [...s.draft, {
        key: key(), productId: product.id, categoryId: product.categoryId || null, variantId, name: variant ? `${product.name} (${variant.name})` : product.name,
        priceCents: Number(variant ? variant.priceCents : product.priceCents), modifiersCents: modifiers.reduce((a, m) => a + Number(m.priceCents || 0), 0),
        modifierIds, modNames: modifiers.map((m) => m.name), taxRates: product.taxRates || [], quantity, notes: '', ageRestricted: product.ageRestricted || null,
      }],
    };
  }),
  updateItem: (k, patch) => set((s) => ({ draft: s.draft.map((d) => (d.key === k ? { ...d, ...patch, quantity: Math.max(1, patch.quantity ?? d.quantity) } : d)) })),
  removeItem: (k) => set((s) => ({ draft: s.draft.filter((d) => d.key !== k) })),
  clearDraft: () => set({ draft: [] }),
}));
