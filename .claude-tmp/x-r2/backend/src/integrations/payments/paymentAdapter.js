/**
 * Payment adapter (Integration Hub, architecture §14). POS code asks the adapter — never a vendor SDK.
 * Card data never touches Abacco: integrated providers use their readers / hosted fields; "manual" mode records
 * a payment taken on an external machine (optionally the last 4 digits).
 */
import { IntegrationError } from '../../shared/errors/index.js';
import { stripeAdapter } from './stripe.adapter.js';
import { squareAdapter } from './square.adapter.js';

const manualAdapter = {
  key: 'manual',
  capabilities: ['payments'],
  async createPayment({ amountCents, method, reference, cardLast4 }) {
    return { status: 'captured', provider: 'manual', reference: reference || null, cardLast4: cardLast4 || null, amountCents, method };
  },
  async refund({ amountCents }) { return { status: 'refunded', provider: 'manual', amountCents }; },
};

/**
 * Kiosk card payments: the self-order flow already confirmed the payment with the provider (Stripe Terminal
 * PaymentIntent read back from Stripe, or the non-production test reader) before it records it here.
 */
const kioskAdapter = {
  key: 'kiosk',
  capabilities: ['payments'],
  async createPayment({ amountCents, method, reference, cardLast4 }) {
    return { status: 'captured', provider: 'kiosk', reference: reference || null, cardLast4: cardLast4 || null, amountCents, method };
  },
  async refund({ amountCents }) { return { status: 'refunded', provider: 'kiosk', amountCents }; },
};

const ADAPTERS = { manual: manualAdapter, stripe: stripeAdapter, square: squareAdapter, kiosk: kioskAdapter };

export function getPaymentAdapter(provider = 'manual') {
  const a = ADAPTERS[provider];
  if (!a) throw new IntegrationError(`Payment provider "${provider}" is not available.`);
  return a;
}

/** Abacco's own subscription billing (owners paying for a plan) — hosted Stripe Checkout. */
export { stripeBilling } from './stripe.billing.js';
/** The business's own Stripe Terminal readers (self-order kiosk card payments). */
export { stripeTerminal } from './stripe.terminal.js';
