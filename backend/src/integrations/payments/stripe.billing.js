import { URLSearchParams } from 'node:url';
import { env } from '../../shared/config/env.js';
import { IntegrationError } from '../../shared/errors/index.js';
import { logger } from '../../shared/logger/index.js';

/**
 * Stripe client for Abacco's OWN subscription billing (owners paying Abacco for a plan). This is not the
 * business's card-taking integration (that is stripe.adapter.js behind paymentAdapter).
 * Uses Stripe-hosted Checkout, so card data never reaches Abacco. Talks to the REST API with fetch (no SDK).
 * Every create call sends an Idempotency-Key so a retried request never opens a second checkout.
 */
const TIMEOUT_MS = 15_000;

export const stripeBilling = {
  /** True when a secret key is configured. Without it, new businesses stay on the free trial. */
  isConfigured: () => Boolean(env.STRIPE_SECRET_KEY),
  /** 'test' for sk_test_ / rk_test_ keys, 'live' otherwise, null when not configured. */
  mode: () => (!env.STRIPE_SECRET_KEY ? null : /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY) ? 'test' : 'live'),

  /**
   * Opens a hosted Checkout Session for a recurring plan price.
   * @param {{ amountCents:number, currency:string, interval:'MONTHLY'|'YEARLY', productName:string, customerEmail?:string,
   *   successUrl:string, cancelUrl:string, clientReferenceId:string, metadata:Record<string,string>, idempotencyKey:string }} p
   */
  async createSubscriptionCheckout(p) {
    const form = {
      mode: 'subscription',
      success_url: p.successUrl,
      cancel_url: p.cancelUrl,
      client_reference_id: p.clientReferenceId,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': p.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(p.amountCents),
      'line_items[0][price_data][recurring][interval]': p.interval === 'YEARLY' ? 'year' : 'month',
      'line_items[0][price_data][product_data][name]': p.productName,
      ...(p.customerEmail ? { customer_email: p.customerEmail } : {}),
    };
    for (const [k, v] of Object.entries(p.metadata)) {
      form[`metadata[${k}]`] = String(v);
      form[`subscription_data[metadata][${k}]`] = String(v);
    }
    return call('POST', '/v1/checkout/sessions', { form, idempotencyKey: p.idempotencyKey });
  },

  /** Reads a Checkout Session back from Stripe (the source of truth for whether it was paid). */
  retrieveCheckoutSession: (id) => call('GET', `/v1/checkout/sessions/${encodeURIComponent(id)}`),
};

async function call(method, path, { form, idempotencyKey } = {}) {
  if (!env.STRIPE_SECRET_KEY) throw new IntegrationError('Online payment is not set up yet.');
  const headers = { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Stripe-Version': '2024-06-20' };
  if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${env.STRIPE_API_BASE.replace(/\/$/, '')}${path}`, { method, headers, body: form ? new URLSearchParams(form).toString() : undefined, signal: ctrl.signal });
  } catch (err) {
    logger.warn({ path, err: err.name }, 'stripe request failed');
    throw new IntegrationError('Stripe did not respond. Please try again.');
  } finally {
    clearTimeout(timer);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Log Stripe's error type/code only (never the key or card details).
    logger.warn({ path, status: res.status, type: body?.error?.type, code: body?.error?.code }, 'stripe request rejected');
    throw new IntegrationError(res.status === 401 ? 'Stripe rejected the API key. Check STRIPE_SECRET_KEY.' : 'Stripe could not process the request. Please try again.');
  }
  return body;
}
