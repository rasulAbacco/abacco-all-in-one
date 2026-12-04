import { api } from '../../../../../shared/api/client.js';

export const recipesApi = {
  list: async () => (await api.get('/food/recipes')).data,
  /** null when the item has no recipe yet. */
  get: async (productId) => {
    try { return (await api.get(`/food/recipes/${productId}`)).data; } catch (e) { if (e.status === 404) return null; throw e; }
  },
  save: async ({ productId, ...body }) => (await api.put(`/food/recipes/${productId}`, body)).data,
  prepList: async (items) => (await api.post('/food/recipes/prep-list', { items })).data,
};
