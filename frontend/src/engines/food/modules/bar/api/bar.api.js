import { api } from '../../../../../shared/api/client.js';

/** Pub & bar: tabs, happy hours and bar stock by measure (bottles / kegs in ml). */
export const barApi = {
  tabs: async () => (await api.get('/food/tabs')).data,
  openTab: async ({ headers, ...body }) => (await api.post('/food/tabs', body, { headers })).data,
  updateTab: async ({ id, headers, ...body }) => (await api.patch(`/food/tabs/${id}`, body, { headers })).data,
  anotherRound: async ({ id, headers }) => (await api.post(`/food/tabs/${id}/another-round`, {}, { headers })).data,
  hold: async ({ id, label }) => (await api.post(`/orders/${id}/hold`, { label })).data,
  resume: async (id) => (await api.post(`/orders/${id}/resume`, {})).data,
  pay: async ({ id, payments, key }) => (await api.post(`/orders/${id}/payments`, { payments }, { idempotent: key })).data,

  happyHours: async () => (await api.get('/food/happy-hours')).data,
  happyNow: async () => (await api.get('/food/happy-hours/now')).data,
  createHappyHour: async (body) => (await api.post('/food/happy-hours', body)).data,
  updateHappyHour: async ({ id, ...body }) => (await api.patch(`/food/happy-hours/${id}`, body)).data,
  removeHappyHour: async (id) => (await api.delete(`/food/happy-hours/${id}`)).data,
  happyReport: async ({ from, to }) => (await api.get('/food/happy-hours/report', { query: { from, to } })).data,

  stock: async () => (await api.get('/food/bar-stock')).data,
  createContainer: async (body) => (await api.post('/food/bar-stock/containers', body)).data,
  createPours: async (body) => (await api.post('/food/bar-stock/pours', body)).data,
  receive: async (body) => (await api.post('/food/bar-stock/receive', body, { idempotent: true })).data,
  kegs: async () => (await api.get('/food/bar-stock/kegs')).data,
  tapKeg: async (body) => (await api.post('/food/bar-stock/kegs', body, { idempotent: true })).data,
  emptyKeg: async ({ id, note }) => (await api.post(`/food/bar-stock/kegs/${id}/empty`, { note }, { idempotent: true })).data,
  counts: async () => (await api.get('/food/bar-stock/counts')).data,
  postCount: async (body) => (await api.post('/food/bar-stock/counts', body, { idempotent: true })).data,
  stockReport: async ({ from, to }) => (await api.get('/food/bar-stock/report', { query: { from, to } })).data,
};
