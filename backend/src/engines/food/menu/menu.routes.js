import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { menuController as c } from './menu.controller.js';
import * as v from './menu.validation.js';

const id = (name) => validate({ params: z.object({ [name]: z.string().uuid() }) });

export const menuRoutes = Router();
menuRoutes.get('/availability', authorize('orders.order.create', P.kdsView, P.menu), validate({ query: v.availabilityQuery }), h(c.availability));
menuRoutes.get('/menus', authorize(P.menu, 'catalog.product.view'), h(c.menus));
menuRoutes.post('/menus', authorize(P.menu), validate({ body: v.menuBody }), h(c.createMenu));
menuRoutes.patch('/menus/:id', authorize(P.menu), id('id'), validate({ body: v.menuUpdate }), h(c.updateMenu));
menuRoutes.delete('/menus/:id', authorize(P.menu), id('id'), h(c.deleteMenu));
menuRoutes.get('/limits', authorize(P.menu, 'catalog.availability.toggle', 'orders.order.create'), h(c.limits));
menuRoutes.put('/limits/:productId', authorize(P.menu, 'catalog.availability.toggle'), id('productId'), validate({ body: v.limitBody }), h(c.setLimit));
menuRoutes.delete('/limits/:productId', authorize(P.menu, 'catalog.availability.toggle'), id('productId'), h(c.clearLimit));
menuRoutes.post('/items/:productId/86', authorize(P.menu, 'catalog.availability.toggle'), id('productId'), validate({ body: z.object({ isAvailable: z.boolean() }) }), h(c.set86));
