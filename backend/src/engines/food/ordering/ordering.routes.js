import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { orderingController as c } from './ordering.controller.js';
import * as v from './ordering.validation.js';

const p = validate({ params: v.orderParams });
export const orderingRoutes = Router();
// Table View cards: running takeaway / delivery / tab bills with their kitchen stage.
orderingRoutes.get('/active', authorize('orders.order.view'), h(c.activeOrders));
orderingRoutes.get('/:orderId/courses', authorize('orders.order.view'), p, h(c.courses));
orderingRoutes.post('/:orderId/fire', authorize('orders.order.create'), p, validate({ body: v.fireBody }), h(c.fireCourse));
orderingRoutes.post('/:orderId/repeat', authorize('orders.order.create'), p, validate({ body: v.repeatBody }), h(c.repeatRound));
// Move items or a whole KOT to another table (same permission as transferring a table).
orderingRoutes.post('/:orderId/move-items', authorize('food.table.manage'), authorize('orders.order.create'), p, validate({ body: v.moveItemsBody }), h(c.moveItems));
orderingRoutes.post('/:orderId/split-by-seat', authorize('orders.order.create'), p, h(c.splitBySeat));
orderingRoutes.get('/:orderId/split-equal', authorize('payments.payment.take', 'orders.order.view'), p, validate({ query: v.splitEqualQuery }), h(c.splitEqual));
orderingRoutes.post('/:orderId/prebill', authorize('orders.order.view'), p, validate({ body: v.prebillBody }), h(c.prebill));
