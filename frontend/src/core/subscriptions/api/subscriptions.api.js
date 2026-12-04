import { api } from '../../../shared/api/client.js';

/** Owner plan & billing for the ACTIVE business (X-Business-Id is added by the client). */
export const subscriptionsApi = {
  current: async () => (await api.get('/subscription')).data,
  options: async () => (await api.get('/subscription/options')).data,
  /** `idempotencyKey` is reused on retry so a double click never opens two Stripe sessions. */
  startCheckout: async ({ planKey, interval, idempotencyKey }) => (await api.post('/subscription/checkout', { planKey, interval }, { idempotent: idempotencyKey })).data,
  confirmCheckout: async (sessionId) => (await api.post('/subscription/checkout/confirm', { sessionId })).data,
};
