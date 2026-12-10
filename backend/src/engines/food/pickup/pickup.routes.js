import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { pickupController as c } from './pickup.controller.js';
import { requirePickup } from './pickup.service.js';
import * as v from './pickup.validation.js';

/**
 * Pickup screen (food engine): the customer order-status TV and the staff pickup counter. Only for platforms whose
 * config has pickupScreen (Fast food, Coffee shop, Juice center, Restaurant takeaway / kiosk, Pub & bar takeaway).
 */
export const pickupRoutes = Router();
pickupRoutes.use(requirePickup());
// The TV is signed in as any staff member who can see orders or the kitchen screen.
pickupRoutes.get('/board', authorize('orders.order.view', P.kdsView, P.pickup), h(c.board));
const params = validate({ params: v.orderParams });
pickupRoutes.post('/orders/:orderId/ready', authorize(P.pickup, P.kdsUpdate), params, h(c.ready));
pickupRoutes.post('/orders/:orderId/call', authorize(P.pickup, P.kdsUpdate, 'orders.order.create'), params, h(c.call));
pickupRoutes.post('/orders/:orderId/collected', authorize(P.pickup, P.kdsUpdate, 'orders.order.create'), params, h(c.collected));
pickupRoutes.post('/orders/:orderId/recall', authorize(P.pickup, P.kdsUpdate), params, h(c.recall));
