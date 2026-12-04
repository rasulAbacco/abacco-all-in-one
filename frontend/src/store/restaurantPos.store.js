import { create } from 'zustand';

const key = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/**
 * Restaurant POS local state: the draft (items not yet saved to the bill), the active seat and course, and
 * the selected table / order type. Saved lines always come from the server (TanStack Query).
 */
export const useRestaurantPosStore = create((set, get) => ({
  orderType: null,
  tableId: null,
  orderId: null,
  seat: 0,
  course: 1,
  draft: [],
  /** Kitchen station chosen on the ticket for the next items (null = the menu's routing). */
  stationId: null,
  /** Customer for the next new bill ({ id, name, phone }); an open bill keeps its own customer on the server. */
  customer: null,
  setStation: (stationId) => set({ stationId: stationId || null }),
  setCustomer: (customer) => set({ customer }),
  setOrderType: (orderType) => set({ orderType, ...(orderType !== 'DINE_IN' ? { tableId: null, orderId: null, draft: [], customer: null } : {}) }),
  selectTable: (tableId, orderId = null) => set({ tableId, orderId, draft: [], seat: 0, customer: null }),
  /** Open an existing bill that has no table (takeaway, delivery, tab) from the table view or bill search. */
  openOrder: (orderType, orderId, tableId = null) => set({ orderType, tableId, orderId, draft: [], seat: 0, customer: null }),
  /** Back to the table view: drop the selected table/bill and any unsaved items, keep the order type. */
  leaveTable: () => set({ tableId: null, orderId: null, draft: [], seat: 0, customer: null }),
  setOrderId: (orderId) => set({ orderId }),
  setSeat: (seat) => set({ seat }),
  setCourse: (course) => set({ course }),
  /** Add an item (optionally a size/variant and add-ons). Identical lines for the same seat and course stack. */
  addItem: (product, modifiers = [], variant = null) => set((s) => {
    const modifiersCents = modifiers.reduce((a, m) => a + Number(m.priceCents || 0), 0);
    const variantId = variant?.id || null;
    const same = s.draft.find((d) => d.productId === product.id && d.variantId === variantId && d.seat === s.seat && d.course === s.course && d.stationId === s.stationId && !d.notes && d.modifierIds.join() === modifiers.map((m) => m.id).join());
    if (same) return { draft: s.draft.map((d) => (d === same ? { ...d, quantity: d.quantity + 1 } : d)) };
    return { draft: [...s.draft, { key: key(), productId: product.id, variantId, name: variant ? `${product.name} (${variant.name})` : product.name, priceCents: Number(variant ? variant.priceCents : product.priceCents), modifiersCents, modifierIds: modifiers.map((m) => m.id), modNames: modifiers.map((m) => m.name), taxRates: product.taxRates || [], quantity: 1, notes: '', seat: s.seat, course: s.course, stationId: s.stationId }] };
  }),
  updateItem: (k, patch) => set((s) => ({ draft: s.draft.map((d) => (d.key === k ? { ...d, ...patch, quantity: Math.max(1, patch.quantity ?? d.quantity) } : d)) })),
  removeItem: (k) => set((s) => ({ draft: s.draft.filter((d) => d.key !== k) })),
  clearDraft: () => set({ draft: [] }),
  reset: () => set({ tableId: null, orderId: null, draft: [], seat: 0, course: 1, customer: null }),
  /** Draft → API line input. */
  draftLines: () => get().draft.map((d) => ({ productId: d.productId, variantId: d.variantId || undefined, quantity: d.quantity, modifierIds: d.modifierIds, notes: d.notes || undefined, seat: d.seat || undefined, course: d.course || undefined, stationId: d.stationId || undefined })),
}));
