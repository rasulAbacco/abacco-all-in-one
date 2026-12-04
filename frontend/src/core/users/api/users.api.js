import { api } from '../../../shared/api/client.js';

/** Users of the active business and the actions on the Users & roles screen. The server enforces every rule. */
export const usersApi = {
  list: async () => (await api.get('/users')).data,
  roles: async () => (await api.get('/roles')).data,
  create: async (body) => (await api.post('/users', body)).data,
  update: async ({ id, ...body }) => (await api.patch(`/users/${id}`, body)).data,
  setStatus: async ({ id, isActive }) => (await api.post(`/users/${id}/status`, { isActive })).data,
  resetPassword: async ({ id, ...body }) => (await api.post(`/users/${id}/reset-password`, body)).data,
  unlock: async (id) => (await api.post(`/users/${id}/unlock`)).data,
  signOut: async (id) => (await api.post(`/users/${id}/sign-out`)).data,
};
