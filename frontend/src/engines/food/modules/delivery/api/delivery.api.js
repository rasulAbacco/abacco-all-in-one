import { api } from '../../../../../shared/api/client.js';

export const deliveryApi = {
  channels: async () => (await api.get('/food/delivery/channels')).data,
  create: async (body) => (await api.post('/food/delivery/channels', body)).data,
  update: async ({ id, ...body }) => (await api.patch(`/food/delivery/channels/${id}`, body)).data,
  report: async (range) => (await api.get('/food/delivery/report', { query: range })).data,
};
