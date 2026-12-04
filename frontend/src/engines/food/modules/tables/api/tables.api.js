import { api } from '../../../../../shared/api/client.js';

export const tablesApi = {
  floor: async () => (await api.get('/food/tables')).data,
  createArea: async (body) => (await api.post('/food/tables/areas', body)).data,
  updateArea: async ({ id, ...body }) => (await api.patch(`/food/tables/areas/${id}`, body)).data,
  createTable: async (body) => (await api.post('/food/tables', body)).data,
  updateTable: async ({ id, ...body }) => (await api.patch(`/food/tables/${id}`, body)).data,
  saveLayout: async (tables) => (await api.put('/food/tables/layout', { tables })).data,
  open: async ({ id, ...body }) => (await api.post(`/food/tables/${id}/open`, body)).data,
  setStatus: async ({ id, status }) => (await api.post(`/food/tables/${id}/status`, { status })).data,
  transfer: async ({ id, toTableId }) => (await api.post(`/food/tables/${id}/transfer`, { toTableId })).data,
  merge: async ({ id, tableIds }) => (await api.post(`/food/tables/${id}/merge`, { tableIds })).data,
  assignServer: async ({ id, serverId }) => (await api.post(`/food/tables/${id}/server`, { serverId })).data,
  servers: async () => (await api.get('/users', { query: { limit: 200 } }).catch(() => ({ data: [] }))).data,
};
