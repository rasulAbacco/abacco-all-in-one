import { create } from 'zustand';

const key = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const sameLine = (d, productId, variantId, modifierIds) => d.productId === productId && d.variantId === variantId && !d.notes && !d.reward && d.modifierIds.join() === modifierIds.join();

/**
 * Counter POS (coffee shop) local state: the cart being rung up, the name to call, the customer and the order type.
 * One drink can be marked as the stamp-card reward (quantity 1: a reward on a line of 3 splits one cup off).
 */
export const useCounterPosStore = create((set, get) => ({
  orderType: null,
  callName: '',
  customer: null,
  draft: [],
  setOrderType: (orderType) => set({ orderType }),
  setCallName: (callName) => set({ callName }),
  setCustomer: (customer) => set((s) => ({ customer, callName: s.callName || (customer?.name ? customer.name.trim().split(/\s+/)[0] : ''), draft: customer ? s.draft : s.draft.map((d) => ({ ...d, reward: false })) })),
  addItem: (product, modifiers = [], variant = null, { quantity = 1, notes = '' } = {}) => set((s) => {
    const variantId = variant?.id || null;
    const modifierIds = modifiers.map((m) => m.id);
    const same = !notes && s.draft.find((d) => sameLine(d, product.id, variantId, modifierIds));
    if (same) return { draft: s.draft.map((d) => (d === same ? { ...d, quantity: d.quantity + quantity } : d)) };
    return {
      draft: [...s.draft, {
        key: key(), productId: product.id, variantId, name: variant ? `${product.name} (${variant.name})` : product.name, priceCents: Number(variant ? variant.priceCents : product.priceCents),
        modifiersCents: modifiers.reduce((a, m) => a + Number(m.priceCents || 0), 0), modifierIds, modNames: modifiers.map((m) => m.name), taxRates: product.taxRates || [], quantity, notes, reward: false, made: product.kind === 'MENU_ITEM' || product.kind === 'BUNDLE',
      }],
    };
  }),
  updateItem: (k, patch) => set((s) => ({ draft: s.draft.map((d) => (d.key === k ? { ...d, ...patch, quantity: d.reward ? 1 : Math.max(1, patch.quantity ?? d.quantity) } : d)) })),
  removeItem: (k) => set((s) => ({ draft: s.draft.filter((d) => d.key !== k) })),
  /** Mark / unmark the free drink. Only one per order; a line with several cups gives up one cup to the reward. */
  toggleReward: (k) => set((s) => {
    const d = s.draft.find((x) => x.key === k);
    if (!d) return {};
    if (d.reward) return { draft: s.draft.map((x) => (x.key === k ? { ...x, reward: false } : x)) };
    const cleared = s.draft.map((x) => ({ ...x, reward: false }));
    if (d.quantity === 1) return { draft: cleared.map((x) => (x.key === k ? { ...x, reward: true } : x)) };
    const i = cleared.findIndex((x) => x.key === k);
    const rest = { ...cleared[i], quantity: d.quantity - 1 };
    const free = { ...cleared[i], key: key(), quantity: 1, reward: true };
    return { draft: [...cleared.slice(0, i), rest, free, ...cleared.slice(i + 1)] };
  }),
  clear: () => set({ draft: [], callName: '', customer: null }),
  lines: () => get().draft,
}));
