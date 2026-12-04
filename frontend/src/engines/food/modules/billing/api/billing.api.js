import { api } from '../../../../../shared/api/client.js';

/** Bills (core orders), payments, tips and receipts used by the restaurant billing screen. */
export const billingApi = {
  openBills: async () => (await api.get('/orders', { query: { status: 'OPEN,HELD,PARTIALLY_PAID', limit: 100 } })).data,
  methods: async () => (await api.get('/payments/methods')).data.filter((m) => m.isActive).map((m) => m.method),
  discount: async ({ id, discount, headers }) => (await api.post(`/orders/${id}/discount`, { discount }, { headers })).data,
  splitItems: async ({ id, lineIds }) => (await api.post(`/orders/${id}/split`, { lineIds })).data,
  splitBySeat: async (id) => (await api.post(`/food/orders/${id}/split-by-seat`, {})).data,
  splitEqual: async ({ id, ways }) => (await api.get(`/food/orders/${id}/split-equal`, { query: { ways } })).data,
  pay: async ({ id, payments, key, headers }) => (await api.post(`/orders/${id}/payments`, { payments }, { idempotent: key, headers })).data,
  voidBill: async ({ id, reason, headers }) => (await api.post(`/orders/${id}/void`, { reason }, { headers })).data,
  adjustTip: async ({ paymentId, tipCents, reason, headers }) => (await api.post(`/payments/${paymentId}/tip`, { tipCents, reason }, { headers })).data,
  emailReceipt: async ({ invoiceId, email }) => (await api.post(`/invoices/${invoiceId}/send`, { email })).data,
};

/** Paid bills from today (tip adjustments, reprints, email receipts). */
billingApi.paidToday = async () => {
  const from = new Date(); from.setHours(0, 0, 0, 0);
  return (await api.get('/orders', { query: { status: 'PAID', from: from.toISOString(), limit: 100 } })).data;
};
