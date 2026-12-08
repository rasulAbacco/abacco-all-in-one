import { api } from '../../../../../shared/api/client.js';

/** Counter service (Coffee shop): pickup board, the usual, stamp card, café report. */
export const counterApi = {
  board: async () => (await api.get('/food/counter/board')).data,
  collected: async (orderId) => (await api.post(`/food/counter/orders/${orderId}/collected`, {})).data,
  usual: async (customerId) => (await api.get(`/food/counter/customers/${customerId}/usual`)).data,
  stamps: async (customerId) => (await api.get(`/food/counter/customers/${customerId}/stamps`)).data,
  report: async ({ from, to }) => (await api.get('/food/counter/report', { query: { from, to } })).data,
};
