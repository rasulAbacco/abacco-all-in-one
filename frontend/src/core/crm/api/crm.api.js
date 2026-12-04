import { api, newKey } from '../../../shared/api/client.js';

/** Customer profile, notes, loyalty points, house accounts and gift cards. */
export const crmApi = {
  customer: async (id) => (await api.get(`/customers/${id}`)).data,
  updateCustomer: async (id, body) => (await api.patch(`/customers/${id}`, body)).data,
  addNote: async (id, body) => (await api.post(`/crm/customers/${id}/notes`, body)).data,
  updateNote: async (id, body) => (await api.patch(`/crm/notes/${id}`, body)).data,
  postLedger: async (id, body) => (await api.post(`/crm/customers/${id}/ledger`, body, { idempotent: newKey() })).data,
  dues: async () => api.get('/crm/dues'),
  reminders: async () => (await api.get('/crm/reminders')).data,
  giftCards: async (q) => api.get('/payments/gift-cards', { query: { q } }),
  giftCard: async (code) => (await api.get(`/payments/gift-cards/${encodeURIComponent(code)}`)).data,
  issueGiftCard: async (body) => (await api.post('/payments/gift-cards', body, { idempotent: newKey() })).data,
  loyalty: async () => ({ pointsPerUnit: 1, pointValueCents: 1, ...((await api.get('/business')).data?.settings?.data?.loyalty || {}) }),
  saveLoyalty: async (loyalty) => (await api.patch('/business/settings', { data: { loyalty } })).data,
};
