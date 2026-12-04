import { api } from '../../../shared/api/client.js';

/** Multi-branch: stores side by side, copy items and prices, stock transfers. */
export const branchesApi = {
  overview: async (q) => api.get('/branches', { query: q }),
  copyCatalog: async (body) => (await api.post('/branches/copy-catalog', body, { idempotent: true })).data,
  transfer: async (body) => (await api.post('/branches/transfers', body, { idempotent: true })).data,
  searchProducts: async (q) => (await api.get('/catalog/products', { query: { q, limit: 20 } })).data,
};
