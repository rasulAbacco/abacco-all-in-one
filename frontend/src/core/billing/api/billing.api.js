import { api } from '../../../shared/api/client.js';

/** Promotions and store coupons (core billing rules). */
export const billingApi = {
  promotions: async (status = 'all') => (await api.get('/promotions', { query: { status } })).data,
  createPromotion: async (body) => (await api.post('/promotions', body)).data,
  updatePromotion: async (id, body) => (await api.patch(`/promotions/${id}`, body)).data,
  coupons: async () => (await api.get('/promotions/coupons')).data,
  createCoupon: async (body) => (await api.post('/promotions/coupons', body)).data,
  updateCoupon: async (id, body) => (await api.patch(`/promotions/coupons/${id}`, body)).data,
};
