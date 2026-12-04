import { create } from 'zustand';
import { lineKey, newClientId, unitPrice } from '../utils/cart.js';

/**
 * Self-order basket (kiosk and table QR). `clientId` makes "Place order" safe to retry: the server returns the same
 * order for the same id, so a double tap or a dropped connection never creates two orders.
 */
export const useSelfOrderCart = create((set, get) => ({
  lines: [], orderType: null, customerName: '', notes: '', tent: '', clientId: newClientId(),
  setOrderType: (orderType) => set({ orderType }),
  setField: (k, v) => set({ [k]: v }),
  add: (product, { variantId = null, modifierIds = [], quantity = 1, notes = '' } = {}) => set((s) => {
    const key = lineKey({ productId: product.id, variantId, modifierIds, notes });
    const existing = s.lines.find((l) => l.key === key);
    if (existing) return { lines: s.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, l.quantity + quantity) } : l)) };
    const { unitPriceCents, modifiersCents, variant, mods } = unitPrice(product, variantId, modifierIds);
    return {
      lines: [...s.lines, {
        key, productId: product.id, name: product.name, imageUrl: product.imageUrl, variantId, variantName: variant?.name || null,
        modifierIds, modifierNames: mods.map((m) => m.name), notes, quantity, unitPriceCents, modifiersCents,
      }],
    };
  }),
  setQty: (key, quantity) => set((s) => ({ lines: quantity <= 0 ? s.lines.filter((l) => l.key !== key) : s.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, quantity) } : l)) })),
  remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
  /** Body for POST /self-order/orders (no prices: the server works them out). */
  orderBody: () => {
    const s = get();
    return {
      clientId: s.clientId, ...(s.orderType ? { orderType: s.orderType } : {}),
      ...(s.customerName.trim() ? { customerName: s.customerName.trim() } : {}), ...(s.notes.trim() ? { notes: s.notes.trim() } : {}), ...(s.tent.trim() ? { tent: s.tent.trim() } : {}),
      lines: s.lines.map((l) => ({ productId: l.productId, variantId: l.variantId, modifierIds: l.modifierIds, quantity: l.quantity, ...(l.notes ? { notes: l.notes } : {}) })),
    };
  },
  /** New guest: empty basket and a fresh order id. */
  reset: () => set({ lines: [], orderType: null, customerName: '', notes: '', tent: '', clientId: newClientId() }),
  /** After an order is placed (table QR keeps the name for the next round). */
  placed: () => set((s) => ({ lines: [], notes: '', clientId: newClientId(), customerName: s.customerName })),
}));
