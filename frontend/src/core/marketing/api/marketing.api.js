import { api } from '../../../shared/api/client.js';

/** Public endpoints only: no session, no business header. */
export const marketingApi = {
  plans: () => api.get('/public/plans', { business: false }).then((r) => r.data),
};
