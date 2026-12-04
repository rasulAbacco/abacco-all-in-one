import { IntegrationError } from '../../shared/errors/index.js';

/** Square (manual mode until an OAuth connection exists). */
export const squareAdapter = {
  key: 'square',
  capabilities: ['payments', 'terminal'],
  async createPayment({ connection }) {
    if (!connection?.accessToken) throw new IntegrationError('Square is not connected for this business.');
    throw new IntegrationError('Square terminal checkout must be confirmed on the reader.');
  },
  async refund() { throw new IntegrationError('Square refunds require a connected account.'); },
};
