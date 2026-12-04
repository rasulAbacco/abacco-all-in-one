import { IntegrationError } from '../../shared/errors/index.js';

/**
 * Stripe (the business's own account) — Terminal / PaymentIntents. Requires credentials saved on the
 * Payment Setup page (integration connection). Until connected, the POS uses manual mode ("card paid").
 */
export const stripeAdapter = {
  key: 'stripe',
  capabilities: ['payments', 'terminal', 'refunds'],
  async createPayment({ connection }) {
    if (!connection?.secretKey) throw new IntegrationError('Stripe is not connected for this business. Use "Card (external machine)" or connect Stripe in Payment Setup.');
    throw new IntegrationError('Stripe Terminal collection runs on the reader; confirm it from the POS reader screen.');
  },
  async refund() { throw new IntegrationError('Stripe refunds require a connected Stripe account.'); },
};
