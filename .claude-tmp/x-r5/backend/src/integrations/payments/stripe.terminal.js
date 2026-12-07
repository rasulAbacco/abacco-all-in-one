import { URLSearchParams } from 'node:url';
import { env } from '../../shared/config/env.js';
import { IntegrationError } from '../../shared/errors/index.js';
import { logger } from '../../shared/logger/index.js';

/**
 * Stripe Terminal, server-driven, with the BUSINESS's own Stripe account (not Abacco's billing key): the server creates
 * a card-present PaymentIntent and sends it to a registered reader; the guest taps / inserts the card on the reader;
 * the server reads the PaymentIntent back from Stripe to confirm. Card data never reaches Abacco.
 * REST with fetch (no SDK). Create calls carry an Idempotency-Key.
 */
const TIMEOUT_MS = 15_000;

async function call(secretKey, method, path, { form, idempotencyKey } = {}) {
  if (!secretKey) throw new IntegrationError('Card payments at the kiosk are not set up. Add the Stripe key in Kiosk & QR ordering.');
  const headers = { Authorization: `Bearer ${secretKey}`, 'Stripe-Version': '2024-06-20' };
  if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${env.STRIPE_API_BASE.replace(/\/$/, '')}${path}`, { method, headers, body: form ? new URLSearchParams(form).toString() : undefined, signal: ctrl.signal });
  } catch (err) {
    logger.warn({ path, err: err.name }, 'stripe terminal request failed');
    throw new IntegrationError('The card service did not respond. Please try again or pay at the counter.');
  } finally {
    clearTimeout(timer);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    logger.warn({ path, status: res.status, type: body?.error?.type, code: body?.error?.code }, 'stripe terminal request rejected');
    const e = new IntegrationError(res.status === 401 ? 'Stripe rejected the kiosk card key.' : body?.error?.code === 'terminal_reader_offline' ? 'The card reader is offline. Please pay at the counter.' : 'The card reader could not start the payment. Please try again or pay at the counter.');
    e.stripeCode = body?.error?.code;
    throw e;
  }
  return body;
}

export const stripeTerminal = {
  isTestKey: (key) => /^(sk|rk)_test_/.test(key || ''),

  /** Card-present PaymentIntent for an order balance (captured automatically when the card is approved). */
  createIntent: (key, { amountCents, currency, orderId, businessId, orderNumber, idempotencyKey }) => call(key, 'POST', '/v1/payment_intents', {
    idempotencyKey,
    form: {
      amount: String(amountCents), currency: currency.toLowerCase(), 'payment_method_types[]': 'card_present', capture_method: 'automatic',
      description: `Order ${orderNumber}`, 'metadata[orderId]': orderId, 'metadata[businessId]': businessId, 'metadata[source]': 'abacco-kiosk',
    },
  }),
  /** Shows the amount on the reader and waits for a card. */
  processOnReader: (key, readerId, paymentIntentId) => call(key, 'POST', `/v1/terminal/readers/${encodeURIComponent(readerId)}/process_payment_intent`, { form: { payment_intent: paymentIntentId } }),
  retrieveIntent: (key, id) => call(key, 'GET', `/v1/payment_intents/${encodeURIComponent(id)}?expand[]=latest_charge`),
  cancelReaderAction: (key, readerId) => call(key, 'POST', `/v1/terminal/readers/${encodeURIComponent(readerId)}/cancel_action`, { form: {} }),
  cancelIntent: (key, id) => call(key, 'POST', `/v1/payment_intents/${encodeURIComponent(id)}/cancel`, { form: {} }),
  /**
   * Pay on the guest's phone: a hosted Stripe Checkout page (cards, Apple Pay, Google Pay) for the order balance. The
   * kiosk shows its URL as a QR code; the server polls the session, so no webhook is needed. Expires after 30 minutes.
   */
  createCheckout: (key, { amountCents, currency, orderId, businessId, orderNumber, label, successUrl, idempotencyKey }) => call(key, 'POST', '/v1/checkout/sessions', {
    idempotencyKey,
    form: {
      mode: 'payment', success_url: successUrl, expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
      'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': currency.toLowerCase(), 'line_items[0][price_data][unit_amount]': String(amountCents),
      'line_items[0][price_data][product_data][name]': label,
      'metadata[orderId]': orderId, 'metadata[businessId]': businessId, 'metadata[source]': 'abacco-kiosk-qr',
      'payment_intent_data[metadata][orderId]': orderId, 'payment_intent_data[description]': `Order ${orderNumber}`,
    },
  }),
  retrieveCheckout: (key, id) => call(key, 'GET', `/v1/checkout/sessions/${encodeURIComponent(id)}`),
  expireCheckout: (key, id) => call(key, 'POST', `/v1/checkout/sessions/${encodeURIComponent(id)}/expire`, { form: {} }),
  /** Test mode only: a simulated reader "taps" a test card (lets you try the whole flow without hardware). */
  simulateTap: (key, readerId) => call(key, 'POST', `/v1/test_helpers/terminal/readers/${encodeURIComponent(readerId)}/present_payment_method`, { form: {} }),
};
