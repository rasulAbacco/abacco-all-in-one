import { api } from '../../../../../shared/api/client.js';

export const foodSafetyApi = {
  list: async (q) => (await api.get('/food/safety', { query: q })).data,
  log: async (body) => (await api.post('/food/safety', body)).data,
};
