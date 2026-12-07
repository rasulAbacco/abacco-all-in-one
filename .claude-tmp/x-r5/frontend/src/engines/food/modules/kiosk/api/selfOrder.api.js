/**
 * Public self-order API (kiosk device / table QR). Deliberately separate from shared/api/client.js: it never sends the
 * staff access token, cookies or X-Business-Id. The server takes the business from the kiosk or table credential.
 */
const BASE = `${import.meta.env.VITE_API_URL || ''}/api/v1/self-order`;

export class SelfOrderError extends Error {
  constructor(status, body) {
    super(body?.error?.message || (status === 429 ? 'Too many requests. Please wait a moment.' : 'Something went wrong. Please try again.'));
    this.status = status;
    this.code = body?.error?.code || 'ERROR';
    this.details = body?.error?.details;
  }
}

/** credential: { mode: 'kiosk', token } | { mode: 'qr', code } */
const authHeader = (c) => (c.mode === 'kiosk' ? `Kiosk ${c.token}` : `Table ${c.code}`);

async function call(credential, method, path, { body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method, credentials: 'omit',
    headers: { Authorization: authHeader(credential), 'X-Requested-With': 'abacco', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new SelfOrderError(res.status, data);
  return data.data;
}

export const selfOrderApi = {
  session: (c) => call(c, 'GET', '/session'),
  menu: (c) => call(c, 'GET', '/menu'),
  placeOrder: (c, body) => call(c, 'POST', '/orders', { body }),
  order: (c, id, statusToken) => call(c, 'GET', `/orders/${id}`, { headers: { 'X-Order-Token': statusToken } }),
  tableRequest: (c, kind) => call(c, 'POST', '/table/request', { body: { kind } }),
  // Card on the kiosk (Stripe Terminal reader next to the screen). The kiosk never sees card data: it only asks the
  // server whether the reader approved the payment.
  startPayment: (c, id, statusToken, method = 'card') => call(c, 'POST', `/orders/${id}/payment`, { body: { method }, headers: { 'X-Order-Token': statusToken } }),
  claimUpi: (c, id, statusToken) => call(c, 'POST', `/orders/${id}/payment/claim`, { headers: { 'X-Order-Token': statusToken } }),
  paymentStatus: (c, id, statusToken) => call(c, 'GET', `/orders/${id}/payment`, { headers: { 'X-Order-Token': statusToken } }),
  cancelPayment: (c, id, statusToken, payAtCounter) => call(c, 'POST', `/orders/${id}/payment/cancel`, { body: { payAtCounter }, headers: { 'X-Order-Token': statusToken } }),
  simulateTap: (c, id, statusToken) => call(c, 'POST', `/orders/${id}/payment/simulate`, { headers: { 'X-Order-Token': statusToken } }),
};

/** Kiosk pairing uses the existing public device endpoint (one-time code from Kiosk & QR ordering). */
export async function pairKiosk(code) {
  const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/v1/device/pair`, {
    method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'abacco' },
    body: JSON.stringify({ code: code.trim().toUpperCase(), appVersion: 'kiosk-web' }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new SelfOrderError(res.status, data);
  if (data.data.device.kind !== 'kiosk') throw new SelfOrderError(403, { error: { code: 'NOT_A_KIOSK', message: 'That code is for another kind of device. Add a kiosk in Kiosk & QR ordering.' } });
  return data.data;
}
