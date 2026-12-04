import { api } from '../../../../../shared/api/client.js';

/** Core order endpoints used by the restaurant POS, plus the food-engine ordering extras. */
export const orderingApi = {
  /** Running bills without a table (takeaway, delivery, tabs) with their kitchen stage, for the Table View. */
  openOrders: async () => (await api.get('/food/orders/active')).data,
  /** Mark every ready ticket of an order served / delivered (same as the KDS "Served" button). */
  serveOrder: async (id) => (await api.post(`/food/kitchen/orders/${id}/served`, {})).data,
  /** Bill-number search (also matches customer name, phone and tab label). */
  findBills: async (q) => (await api.get('/orders', { query: { q, limit: 10 } })).data,
  /** KOT lookup: by number (top-bar search) or every KOT of one bill (move dialog). */
  findKots: async ({ q, orderId }) => (await api.get('/food/kitchen/tickets/find', { query: { q, orderId } })).data,
  /** Move items (lineIds) or a whole KOT (ticketId) to another table; a free table gets a new bill. */
  moveItems: async ({ id, toTableId, lineIds, ticketId }) => (await api.post(`/food/orders/${id}/move-items`, { toTableId, lineIds, ticketId })).data,
  /** Kitchen stations for the "send to kitchen" picker. */
  stations: async () => (await api.get('/food/kitchen/stations')).data,
  /** Customer search / quick add for the ticket's customer picker. */
  customers: async (q) => (await api.get('/customers', { query: { q, limit: 8 } })).data,
  createCustomer: async (body) => (await api.post('/customers', body)).data,
  order: async (id) => (await api.get(`/orders/${id}`)).data,
  create: async (body, headers) => (await api.post('/orders', body, { headers })).data,
  addLines: async ({ id, lines, sendToKitchen, headers }) => (await api.post(`/orders/${id}/lines`, { lines, sendToKitchen }, { headers })).data,
  updateLine: async ({ id, lineId, headers, ...body }) => (await api.patch(`/orders/${id}/lines/${lineId}`, body, { headers })).data,
  voidLine: async ({ id, lineId, reason, headers }) => (await api.post(`/orders/${id}/lines/${lineId}/void`, { reason }, { headers })).data,
  compLine: async ({ id, lineId, reason, headers }) => (await api.post(`/orders/${id}/lines/${lineId}/comp`, { reason }, { headers })).data,
  uncompLine: async ({ id, lineId, headers }) => (await api.post(`/orders/${id}/lines/${lineId}/uncomp`, {}, { headers })).data,
  send: async ({ id, lineIds }) => (await api.post(`/orders/${id}/send`, lineIds ? { lineIds } : {})).data,
  update: async ({ id, ...body }) => (await api.patch(`/orders/${id}`, body)).data,
  checkout: async ({ body, key, headers }) => (await api.post('/orders/checkout', body, { idempotent: key, headers })).data,
  courses: async (id) => (await api.get(`/food/orders/${id}/courses`)).data,
  fire: async ({ id, course }) => (await api.post(`/food/orders/${id}/fire`, { course })).data,
  repeat: async ({ id, lineIds }) => (await api.post(`/food/orders/${id}/repeat`, lineIds ? { lineIds } : {})).data,
  prebill: async (id, markTable = true) => (await api.post(`/food/orders/${id}/prebill`, { markTable })).data,
  snapshot: async () => (await api.get('/snapshot', { base: '/sync/v1' })).data,
  availability: async () => (await api.get('/food/menu/availability')).data,
};

/** Age / ID check for restricted items (pub & bar). orderId omitted = check before the bill exists (counter sale). */
orderingApi.idCheck = async (body) => (await api.post('/food/id-checks', body)).data;
