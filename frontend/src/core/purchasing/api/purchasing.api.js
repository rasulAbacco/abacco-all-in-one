import { api } from '../../../shared/api/client.js';

/** Purchase orders: draft → approve → send → receive (part or full) → close, or cancel before anything arrives. */
export const purchasingApi = {
  list: async (query = {}) => (await api.get('/purchasing/orders', { query: { limit: 200, ...query } })).data,
  summary: async () => (await api.get('/purchasing/orders/summary')).data,
  get: async (id) => (await api.get(`/purchasing/orders/${id}`)).data,
  create: async (body) => (await api.post('/purchasing/orders', body)).data,
  update: async ({ id, ...body }) => (await api.patch(`/purchasing/orders/${id}`, body)).data,
  submit: async (id) => (await api.post(`/purchasing/orders/${id}/submit`, {})).data,
  approve: async (id) => (await api.post(`/purchasing/orders/${id}/approve`, {})).data,
  send: async (id) => (await api.post(`/purchasing/orders/${id}/send`, {})).data,
  cancel: async ({ id, reason }) => (await api.post(`/purchasing/orders/${id}/cancel`, { reason })).data,
  close: async ({ id, note }) => (await api.post(`/purchasing/orders/${id}/close`, { note })).data,
  /** Stock in. `key` is the idempotency key for this receive dialog, so a retry or double click never doubles stock. */
  receive: async ({ id, key, ...body }) => (await api.post(`/purchasing/orders/${id}/receive`, body, { idempotent: key || true })).data,
  /** Delivery without a purchase order (direct store delivery). Idempotency key: a retry never doubles stock. */
  receiveDelivery: async ({ key, ...body }) => (await api.post('/purchasing/receipts', body, { idempotent: key || true })).data,
  receipts: async () => (await api.get('/purchasing/receipts')).data,
  reorderSuggestions: async (productIds) => (await api.get('/purchasing/reorder', { query: productIds?.length ? { productIds: productIds.join(',') } : {} })).data,
  createReorder: async (lines) => (await api.post('/purchasing/reorder', { lines })).data,
};
