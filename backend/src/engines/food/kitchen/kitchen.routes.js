import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { kitchenController as c } from './kitchen.controller.js';
import * as v from './kitchen.validation.js';

const uuidParam = (name) => validate({ params: z.object({ [name]: z.string().uuid() }).passthrough() });

export const kitchenRoutes = Router();
// The POS "send to kitchen" picker lists stations too, so anyone who rings up orders can read them.
kitchenRoutes.get('/stations', authorize(P.kdsView, P.floor, 'orders.order.create'), h(c.stations));
kitchenRoutes.post('/stations', authorize(P.floor), validate({ body: v.stationBody }), h(c.createStation));
kitchenRoutes.patch('/stations/:id', authorize(P.floor), validate({ body: v.stationBody.partial() }), h(c.updateStation));
kitchenRoutes.get('/routes', authorize(P.kdsView, P.floor), h(c.routes));
kitchenRoutes.put('/routes', authorize(P.floor), validate({ body: v.routesBody }), h(c.saveRoutes));
// KOT number search from the POS: anyone who can see bills (cashiers and waiters as well as the kitchen).
kitchenRoutes.get('/tickets/find', authorize('orders.order.view', P.kdsView), validate({ query: v.findQuery }), h(c.findTickets));
kitchenRoutes.get('/tickets', authorize(P.kdsView), validate({ query: v.boardQuery }), h(c.board));
kitchenRoutes.get('/all-day', authorize(P.kdsView), validate({ query: v.boardQuery.pick({ stationId: true }) }), h(c.allDay));
kitchenRoutes.get('/expo', authorize(P.kdsView), h(c.expo));
kitchenRoutes.post('/orders/:orderId/served', authorize(P.kdsUpdate, P.tableManage), uuidParam('orderId'), h(c.serveOrder));
kitchenRoutes.post('/tickets/:id/status', authorize(P.kdsUpdate, P.tableManage), validate({ body: v.ticketStatusBody }), h(c.setStatus));
kitchenRoutes.post('/tickets/:id/items/:itemId/status', authorize(P.kdsUpdate), validate({ body: v.itemStatusBody }), h(c.setItemStatus));
kitchenRoutes.post('/tickets/:id/priority', authorize(P.kdsUpdate, P.tableManage), validate({ body: v.priorityBody }), h(c.setPriority));
kitchenRoutes.post('/tickets/:id/remake', authorize(P.kdsUpdate), uuidParam('id'), validate({ body: v.remakeBody }), h(c.remake));
kitchenRoutes.get('/tickets/:id/recipes', authorize(P.kdsView), uuidParam('id'), h(c.recipes));
kitchenRoutes.post('/tickets/:id/print', authorize(P.kdsView, P.tableManage), h(c.print));
