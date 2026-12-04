import { api } from '../../../../../shared/api/client.js';

export const menuApi = {
  menus: async () => (await api.get('/food/menu/menus')).data,
  createMenu: async (body) => (await api.post('/food/menu/menus', body)).data,
  updateMenu: async ({ id, ...body }) => (await api.patch(`/food/menu/menus/${id}`, body)).data,
  deleteMenu: async (id) => (await api.delete(`/food/menu/menus/${id}`)).data,
  limits: async () => (await api.get('/food/menu/limits')).data,
  setLimit: async ({ productId, remaining, dailyQty }) => (await api.put(`/food/menu/limits/${productId}`, { remaining, dailyQty })).data,
  clearLimit: async (productId) => (await api.delete(`/food/menu/limits/${productId}`)).data,
  set86: async ({ productId, isAvailable }) => (await api.post(`/food/menu/items/${productId}/86`, { isAvailable })).data,
  /** Nutrition, diet tags and allergens live in product.attributes (core catalog). */
  saveAttributes: async ({ product, attributes }) => (await api.patch(`/catalog/products/${product.id}`, { attributes: { ...(product.attributes || {}), ...attributes }, version: product.version })).data,

  // ── menu items (core catalog products) for the menu card screen ──
  /** Every item, active and inactive, all pages (the API pages at 200). */
  items: async () => {
    const out = [];
    let cursor;
    for (let page = 0; page < 25; page += 1) {
      const r = await api.get('/catalog/products', { query: { active: 'all', limit: 200, cursor } });
      out.push(...r.data);
      cursor = r.nextCursor;
      if (!cursor) break;
    }
    return out;
  },
  item: async (id) => (await api.get(`/catalog/products/${id}`)).data,
  createItem: async (body) => (await api.post('/catalog/products', body)).data,
  updateItem: async ({ id, ...body }) => (await api.patch(`/catalog/products/${id}`, body)).data,
  deleteItem: async (id) => (await api.delete(`/catalog/products/${id}`)).data,
  modifierGroups: async () => (await api.get('/catalog/modifier-groups')).data,
  createModifierGroup: async (body) => (await api.post('/catalog/modifier-groups', body)).data,
  /** Kitchen sections come from the KDS module; a business without it (or a user without access) gets none. */
  stations: async () => { try { return (await api.get('/food/kitchen/stations')).data; } catch { return []; } },
  stationRoutes: async () => { try { return (await api.get('/food/kitchen/routes')).data; } catch { return []; } },
};
