import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { tablesController as c } from './tables.controller.js';
import * as v from './tables.validation.js';

export const tablesRoutes = Router();
// The POS opens on the table view, so anyone who rings up orders (cashiers too) can see the floor.
tablesRoutes.get('/', authorize(P.tableView, P.tableManage, P.floor, 'orders.order.create'), h(c.floor));
tablesRoutes.post('/areas', authorize(P.floor), validate({ body: v.areaBody }), h(c.createArea));
tablesRoutes.patch('/areas/:id', authorize(P.floor), validate({ body: v.areaBody.partial() }), h(c.updateArea));
tablesRoutes.put('/layout', authorize(P.floor), validate({ body: v.layoutBody }), h(c.saveLayout));
tablesRoutes.post('/', authorize(P.floor), validate({ body: v.tableBody }), h(c.createTable));
tablesRoutes.patch('/:id', authorize(P.floor), validate({ body: v.tableUpdate }), h(c.updateTable));
tablesRoutes.post('/:id/status', authorize(P.tableManage), validate({ body: v.statusBody }), h(c.setStatus));
// Seating a table opens a bill: allowed for anyone who rings up orders (cashiers take dine-in orders too).
tablesRoutes.post('/:id/open', authorize('orders.order.create'), validate({ body: v.openBody }), h(c.open));
tablesRoutes.post('/:id/server', authorize(P.floor, 'orders.order.edit'), validate({ body: v.assignServerBody }), h(c.assignServer));
tablesRoutes.post('/:id/transfer', authorize(P.tableManage), validate({ body: v.transferBody }), h(c.transfer));
tablesRoutes.post('/:id/merge', authorize(P.tableManage), validate({ body: v.mergeBody }), h(c.merge));
