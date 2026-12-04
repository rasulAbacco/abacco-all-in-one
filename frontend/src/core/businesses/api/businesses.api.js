import { api } from '../../../shared/api/client.js';

/** Account-level business endpoints (no X-Business-Id needed). */
export const businessesApi = {
  mine: async () => (await api.get('/businesses', { business: false })).data,
  catalog: async () => (await api.get('/businesses/catalog', { business: false })).data,
  /** `idempotencyKey` is kept for the whole form, so a retry never creates a second business. */
  create: async ({ idempotencyKey, ...body }) => (await api.post('/businesses', body, { business: false, idempotent: idempotencyKey })).data,
};
