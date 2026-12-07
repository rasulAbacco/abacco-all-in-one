import { subscriptionsService } from './subscriptions.service.js';
import { subscriptionCheckoutService as checkout } from './checkout.service.js';

export const subscriptionsController = {
  current: async (req, res) => res.json(await subscriptionsService.current(req.ctx)),
  plans: async (_req, res) => res.json(await subscriptionsService.plans()),
  publicPlans: async (_req, res) => { res.set('Cache-Control', 'public, max-age=300'); res.json(await subscriptionsService.publicCatalog()); },
  options: async (req, res) => res.json(await checkout.options(req.ctx)),
  checkout: async (req, res) => res.status(201).json(await checkout.start(req.ctx, req.auth, req.valid.body, req.get('idempotency-key'))),
  confirm: async (req, res) => res.json(await checkout.confirm(req.ctx, req.auth, req.valid.body)),
};
