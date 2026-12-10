import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { idempotency } from '../../../shared/middleware/idempotency.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { requireBar } from './bar.service.js';
import { barController as c } from './bar.controller.js';
import * as v from './bar.validation.js';

/** Bar tabs (orders of type TAB): tab rail, open, rename / card / limit, "same again". Paying uses /orders/:id/payments. */
export const tabsRoutes = Router();
tabsRoutes.get('/', authorize('orders.order.view'), h(c.tabs));
tabsRoutes.post('/', authorize('orders.order.create'), validate({ body: v.openTabBody }), h(c.openTab));
tabsRoutes.patch('/:id', authorize('orders.order.create'), validate({ params: v.idParam, body: v.updateTabBody }), h(c.updateTab));
tabsRoutes.post('/:id/another-round', authorize('orders.order.create'), validate({ params: v.idParam }), h(c.anotherRound));

/** Happy hours (Pub & bar config barService.happyHour). */
export const happyHoursRoutes = Router();
happyHoursRoutes.use(requireBar('happyHour'));
happyHoursRoutes.get('/', authorize(P.happyHour, 'orders.order.create'), h(c.happyHours));
happyHoursRoutes.get('/now', authorize('orders.order.create', 'orders.order.view'), h(c.happyNow));
happyHoursRoutes.get('/report', authorize(P.reports, 'reports.sales.view'), validate({ query: v.range }), h(c.happyReport));
happyHoursRoutes.post('/', authorize(P.happyHour), validate({ body: v.happyHourBody }), h(c.createHappyHour));
happyHoursRoutes.patch('/:id', authorize(P.happyHour), validate({ params: v.idParam, body: v.happyHourUpdate }), h(c.updateHappyHour));
happyHoursRoutes.delete('/:id', authorize(P.happyHour), validate({ params: v.idParam }), h(c.removeHappyHour));

/** Bar stock by measure: bottles and kegs in ml, pours, deliveries, kegs on tap, shelf counts (config barService.measures). */
export const barStockRoutes = Router();
barStockRoutes.use(requireBar('measures'));
barStockRoutes.get('/', authorize('inventory.stock.view'), h(c.stock));
barStockRoutes.get('/report', authorize('reports.inventory.view', P.reports), validate({ query: v.range }), h(c.stockReport));
barStockRoutes.post('/containers', authorize('catalog.product.manage'), validate({ body: v.containerBody }), h(c.createContainer));
barStockRoutes.put('/containers/:id', authorize('catalog.product.manage'), validate({ params: v.idParam, body: v.setContainerBody }), h(c.setContainer));
barStockRoutes.post('/pours', authorize('catalog.product.manage'), validate({ body: v.poursBody }), h(c.createPours));
barStockRoutes.post('/receive', authorize('inventory.stock.adjust', 'purchasing.receipt.create'), idempotency(), validate({ body: v.receiveBody }), h(c.receive));
barStockRoutes.get('/kegs', authorize('inventory.stock.view', P.keg), h(c.kegs));
barStockRoutes.post('/kegs', authorize(P.keg), idempotency(), validate({ body: v.tapBody }), h(c.tapKeg));
barStockRoutes.post('/kegs/:id/empty', authorize(P.keg), idempotency(), validate({ params: v.idParam, body: v.emptyBody }), h(c.emptyKeg));
barStockRoutes.get('/counts', authorize('inventory.count.manage', 'reports.inventory.view'), h(c.counts));
barStockRoutes.post('/counts', authorize('inventory.count.manage'), idempotency(), validate({ body: v.countBody }), h(c.postCount));
