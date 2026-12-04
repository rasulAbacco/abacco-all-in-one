import { api } from '../../../../../shared/api/client.js';

export const tipsApi = {
  summary: async (range) => (await api.get('/food/tips/summary', { query: range })).data,
  pool: async ({ positions, ...q }) => (await api.get('/food/tips/pool', { query: { ...q, positions: positions?.length ? positions.join(',') : undefined } })).data,
  distributions: async () => (await api.get('/food/tips/distributions')).data,
  distribution: async (id) => (await api.get(`/food/tips/distributions/${id}`)).data,
  /** Finalize a payout. Same key on retry so a double click never pays twice. */
  distribute: async ({ key, ...body }) => (await api.post('/food/tips/distributions', body, { idempotent: key })).data,
};
