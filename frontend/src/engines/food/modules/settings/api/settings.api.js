import { api } from '../../../../../shared/api/client.js';

export const foodSettingsApi = {
  get: async () => (await api.get('/food/settings')).data,
  update: async (body) => (await api.put('/food/settings', body)).data,
};
