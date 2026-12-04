import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { foodSettingsController as c } from './settings.controller.js';
import { foodSettingsBody } from './settings.validation.js';

export const foodSettingsRoutes = Router();
foodSettingsRoutes.get('/', authorize(P.tableView, P.kdsView, P.settings, 'orders.order.create'), h(c.get));
foodSettingsRoutes.put('/', authorize(P.settings, 'settings.business.manage'), validate({ body: foodSettingsBody }), h(c.update));
