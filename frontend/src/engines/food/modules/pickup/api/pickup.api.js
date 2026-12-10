import { api } from '../../../../../shared/api/client.js';

/** Pickup screen (food engine): today's board, and the staff actions (mark ready, call again, collected, back). */
export const pickupApi = {
  board: async () => (await api.get('/food/pickup/board')).data,
  ready: async (orderId) => (await api.post(`/food/pickup/orders/${orderId}/ready`, {})).data,
  call: async (orderId) => (await api.post(`/food/pickup/orders/${orderId}/call`, {})).data,
  collected: async (orderId) => (await api.post(`/food/pickup/orders/${orderId}/collected`, {})).data,
  recall: async (orderId) => (await api.post(`/food/pickup/orders/${orderId}/recall`, {})).data,
};
