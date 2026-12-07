import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { idempotency } from '../../shared/middleware/idempotency.js';
import { validate } from '../../shared/middleware/validate.js';
import { subscriptionsController as c } from './subscriptions.controller.js';
import { SUBSCRIPTION_PERMISSIONS as P } from './subscriptions.permissions.js';
import * as v from './subscriptions.validation.js';

/** Mounted with planGuard({ always: true }) so a suspended owner can still see and pay. */
export const subscriptionsRoutes = Router();
subscriptionsRoutes.get('/', authorize(P.manage), h(c.current));
subscriptionsRoutes.get('/plans', h(c.plans));
// Owner self-serve upgrade (trial → paid, or renew) through hosted Stripe Checkout.
subscriptionsRoutes.get('/options', authorize(P.manage), h(c.options));
subscriptionsRoutes.post('/checkout', authorize(P.manage), idempotency(), validate({ body: v.checkoutBody }), h(c.checkout));
subscriptionsRoutes.post('/checkout/confirm', authorize(P.manage), validate({ body: v.confirmBody }), h(c.confirm));

/** Public (no sign-in): the marketing site's pricing page. Read-only, public plans only. */
export const publicSubscriptionRoutes = Router();
publicSubscriptionRoutes.get('/plans', h(c.publicPlans));
