import { api } from '../../../../../shared/api/client.js';

/** Juice center: fresh produce (fruit stock by weight with use-by batches, waste, write-off), combos, juice report. */
export const juiceApi = {
  produce: async () => (await api.get('/food/produce')).data,
  createProduce: async (body) => (await api.post('/food/produce', body)).data,
  setProduce: async ({ id, ...body }) => (await api.put(`/food/produce/${id}`, body)).data,
  receive: async (body) => (await api.post('/food/produce/receive', body, { idempotent: true })).data,
  waste: async (body) => (await api.post('/food/produce/waste', body, { idempotent: true })).data,
  writeOffExpired: async (body = {}) => (await api.post('/food/produce/write-off-expired', body, { idempotent: true })).data,
  report: async ({ from, to }) => (await api.get('/food/produce/report', { query: { from, to } })).data,

  /** Production run (cold-pressed bottles): uses the recipe's fruit now, adds bottles with a use-by date. */
  production: async (body) => (await api.post('/food/production', body)).data,

  combos: async () => (await api.get('/food/combos')).data,
  createCombo: async (body) => (await api.post('/food/combos', body)).data,
  updateCombo: async ({ id, ...body }) => (await api.put(`/food/combos/${id}`, body)).data,
};
