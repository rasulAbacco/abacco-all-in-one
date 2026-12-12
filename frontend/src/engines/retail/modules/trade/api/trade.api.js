import { api } from '../../../../../shared/api/client.js';

/** Hardware trade counter: contractor accounts (terms, standing, statement) and quotes → invoices. */
export const tradeApi = {
  accounts: async ({ includeInactive } = {}) => api.get('/retail/trade-accounts', { query: { includeInactive } }),
  account: async (customerId) => (await api.get(`/retail/trade-accounts/${customerId}`)).data,
  /** The contractor's terms for the till, or null when the customer is not on trade terms (or offline). */
  terms: async (customerId) => { try { return (await api.get(`/retail/trade-accounts/${customerId}`)).data; } catch (e) { if (e.status === 404 || e instanceof TypeError) return null; throw e; } },
  open: async (body) => (await api.post('/retail/trade-accounts', body)).data,
  update: async ({ customerId, ...body }) => (await api.put(`/retail/trade-accounts/${customerId}`, body)).data,
  statement: async ({ customerId, from, to }) => (await api.get(`/retail/trade-accounts/${customerId}/statement`, { query: { from, to } })).data,
  payment: async ({ customerId, ...body }) => (await api.post(`/crm/customers/${customerId}/ledger`, { ledger: 'house', type: 'payment', ...body }, { idempotent: true })).data,

  quotes: async (query = {}) => (await api.get('/retail/quotes', { query })).data,
  quote: async (id) => (await api.get(`/retail/quotes/${id}`)).data,
  createQuote: async (body, headers) => (await api.post('/retail/quotes', body, { headers })).data,
  updateQuote: async ({ id, ...body }, headers) => (await api.patch(`/retail/quotes/${id}`, body, { headers })).data,
  setStatus: async ({ id, status }) => (await api.post(`/retail/quotes/${id}/status`, { status })).data,
  /** settle 'account' charges the contractor (invoice now); 'till' parks the bill for the till. One key per click. */
  convert: async ({ id, settle, key }, headers) => (await api.post(`/retail/quotes/${id}/convert`, { settle }, { idempotent: key, headers })).data,
};
