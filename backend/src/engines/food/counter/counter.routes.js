import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { moduleGuard } from '../../../shared/middleware/moduleGuard.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { counterController as c } from './counter.controller.js';
import { requireCounter } from './counter.service.js';
import * as v from './counter.validation.js';

/** Counter service (Coffee shop): only for platforms whose config has counterService. */
export const counterRoutes = Router();
counterRoutes.use(requireCounter());
// Pickup board (TV for customers, or the hand-off screen): anyone who sees orders or the barista screen.
counterRoutes.get('/board', requireCounter('pickupBoard'), authorize('orders.order.view', P.kdsView), h(c.board));
counterRoutes.post('/orders/:orderId/collected', requireCounter('pickupBoard'), authorize('orders.order.create', P.kdsUpdate), validate({ params: v.orderParams }), h(c.collected));
counterRoutes.get('/customers/:customerId/usual', requireCounter('usual'), authorize('orders.order.create'), validate({ params: v.customerParams }), h(c.usual));
counterRoutes.get('/customers/:customerId/stamps', authorize('orders.order.create', 'customers.customer.view'), validate({ params: v.customerParams }), h(c.stamps));
counterRoutes.get('/report', moduleGuard('reports'), authorize(P.reports, 'reports.sales.view'), validate({ query: v.rangeQuery }), h(c.report));
