import { api } from '../../../shared/api/client.js';

/** Core catalog: categories (products are managed per engine, e.g. the food menu cards). */
export const catalogApi = {
  categories: async () => (await api.get('/catalog/categories')).data,
  createCategory: async (body) => (await api.post('/catalog/categories', body)).data,
  updateCategory: async ({ id, ...body }) => (await api.patch(`/catalog/categories/${id}`, body)).data,
  removeCategory: async (id) => (await api.delete(`/catalog/categories/${id}`)).data,
};
