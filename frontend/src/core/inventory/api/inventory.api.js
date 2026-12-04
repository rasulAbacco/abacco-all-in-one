import { api } from '../../../shared/api/client.js';

export const inventoryApi = {
  /** Stock-tracked items with on-hand quantity, value and OK / LOW / OUT status, plus a summary. */
  levels: async () => { const r = await api.get('/inventory/levels'); return { rows: r.data, summary: r.summary }; },
  /** Stock in, set to a counted quantity, or record waste. Idempotency key: a retry never doubles stock. */
  /** Batches with stock left, soonest expiry first (FEFO order). */
  batches: async () => (await api.get('/inventory/batches')).data,
  adjust: async (body) => (await api.post('/inventory/adjustments', body, { idempotent: true })).data,
};
