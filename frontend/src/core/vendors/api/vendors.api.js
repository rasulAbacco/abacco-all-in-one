import { api } from '../../../shared/api/client.js';

/** Suppliers (vendors) of the active business. The list carries open purchase order count and value per supplier. */
export const vendorsApi = {
  list: async (query = {}) => (await api.get('/suppliers', { query: { limit: 200, ...query } })).data,
  get: async (id) => (await api.get(`/suppliers/${id}`)).data,
  create: async (body) => (await api.post('/suppliers', body)).data,
  update: async ({ id, ...body }) => (await api.patch(`/suppliers/${id}`, body)).data,
  remove: async (id) => (await api.del(`/suppliers/${id}`)).data,
};
