import { api } from '../../../../../shared/api/client.js';

export const kitchenApi = {
  stations: async () => (await api.get('/food/kitchen/stations')).data,
  createStation: async (body) => (await api.post('/food/kitchen/stations', body)).data,
  updateStation: async ({ id, ...body }) => (await api.patch(`/food/kitchen/stations/${id}`, body)).data,
  routes: async () => (await api.get('/food/kitchen/routes')).data,
  saveRoutes: async (routes) => (await api.put('/food/kitchen/routes', { routes })).data,
  tickets: async ({ stationId, view }) => (await api.get('/food/kitchen/tickets', { query: { stationId, view } })).data,
  allDay: async ({ stationId }) => (await api.get('/food/kitchen/all-day', { query: { stationId } })).data,
  expo: async () => (await api.get('/food/kitchen/expo')).data,
  serveOrder: async (orderId) => (await api.post(`/food/kitchen/orders/${orderId}/served`, {})).data,
  setStatus: async ({ id, status }) => (await api.post(`/food/kitchen/tickets/${id}/status`, { status })).data,
  setItemStatus: async ({ id, itemId, status }) => (await api.post(`/food/kitchen/tickets/${id}/items/${itemId}/status`, { status })).data,
  setPriority: async ({ id, priority }) => (await api.post(`/food/kitchen/tickets/${id}/priority`, { priority })).data,
  /** Remake (wrong / spilled drink): a new RUSH ticket for the chosen items, the bill does not change. */
  remake: async ({ id, itemIds, reason }) => (await api.post(`/food/kitchen/tickets/${id}/remake`, { itemIds, reason })).data,
  /** Recipe on screen: how to make each item (size-specific recipe first). */
  recipes: async (id) => (await api.get(`/food/kitchen/tickets/${id}/recipes`)).data,
  print: async (id) => (await api.post(`/food/kitchen/tickets/${id}/print`, {})).data,
  set86: async ({ productId, isAvailable }) => (await api.post(`/food/menu/items/${productId}/86`, { isAvailable })).data,
};
