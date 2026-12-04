import { api } from '../../../../../shared/api/client.js';

export const wasteApi = {
  list: async (range) => (await api.get('/food/waste', { query: range })).data,
  log: async (body) => (await api.post('/food/waste', body)).data,
};
