import { api } from '../../../../../shared/api/client.js';

export const reservationsApi = {
  list: async ({ date, to, status }) => (await api.get('/food/reservations', { query: { date, to, status } })).data,
  create: async (body) => (await api.post('/food/reservations', body)).data,
  update: async ({ id, ...body }) => (await api.patch(`/food/reservations/${id}`, body)).data,
  setStatus: async ({ id, status, tableId }) => (await api.post(`/food/reservations/${id}/status`, { status, ...(tableId ? { tableId } : {}) })).data,
  setDeposit: async ({ id, ...body }) => (await api.post(`/food/reservations/${id}/deposit`, body)).data,
  suggest: async ({ reservedFor, partySize, durationMin, excludeId }) => (await api.get('/food/reservations/suggest-tables', { query: { reservedFor, partySize, durationMin, excludeId } })).data,
};

export const waitlistApi = {
  list: async (view = 'active') => (await api.get('/food/waitlist', { query: { view } })).data,
  add: async (body) => (await api.post('/food/waitlist', body)).data,
  update: async ({ id, ...body }) => (await api.patch(`/food/waitlist/${id}`, body)).data,
  setStatus: async ({ id, status }) => (await api.post(`/food/waitlist/${id}/status`, { status })).data,
  seat: async ({ id, tableId }) => (await api.post(`/food/waitlist/${id}/seat`, { tableId })).data,
};
