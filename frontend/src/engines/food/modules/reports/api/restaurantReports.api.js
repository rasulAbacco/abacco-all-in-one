import { api } from '../../../../../shared/api/client.js';

export const restaurantReportsApi = {
  summary: async (range) => (await api.get('/food/reports/summary', { query: range })).data,
  menuEngineering: async (range) => (await api.get('/food/reports/menu-engineering', { query: range })).data,
  foodCost: async (range) => (await api.get('/food/reports/food-cost', { query: range })).data,
};
