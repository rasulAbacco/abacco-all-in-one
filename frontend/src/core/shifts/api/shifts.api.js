import { api } from '../../../shared/api/client.js';

/** Rota (shifts) and leave requests for the staff of this business. */
export const shiftsApi = {
  staff: async () => (await api.get('/staff')).data,
  shifts: async (from, to) => (await api.get('/staff/shifts', { query: { from, to } })).data,
  createShift: async (body) => (await api.post('/staff/shifts', body)).data,
  updateShift: async (id, body) => (await api.patch(`/staff/shifts/${id}`, body)).data,
  leave: async (status) => (await api.get('/staff/leave', { query: { status } })).data,
  requestLeave: async (body) => (await api.post('/staff/leave', body)).data,
  decideLeave: async (id, decision) => (await api.post(`/staff/leave/${id}/decision`, { decision })).data,
};
