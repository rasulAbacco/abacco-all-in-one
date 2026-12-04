import { api } from '../../../shared/api/client.js';

/** Advanced analytics (plan module). */
export const reportsApi = {
  advanced: async (query) => (await api.get('/reports/advanced', { query })).data,
};
