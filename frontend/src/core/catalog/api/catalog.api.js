import { api } from '../../../shared/api/client.js';

/** Core catalog: categories (products are managed per engine, e.g. the food menu cards). */
export const catalogApi = {
  categories: async () => (await api.get('/catalog/categories')).data,
  createCategory: async (body) => (await api.post('/catalog/categories', body)).data,
  updateCategory: async ({ id, ...body }) => (await api.patch(`/catalog/categories/${id}`, body)).data,
  removeCategory: async (id) => (await api.delete(`/catalog/categories/${id}`)).data,
  /** Sample menu / product list for this platform: what it offers, and load it (items already there are skipped). */
  sampleInfo: async () => (await api.get('/catalog/sample-data')).data,
  loadSample: async () => (await api.post('/catalog/sample-data', {})).data,
};
