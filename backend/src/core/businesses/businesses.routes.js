import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { businessesController as c } from './businesses.controller.js';
import { BUSINESS_PERMISSIONS as P } from './businesses.permissions.js';
import * as v from './businesses.validation.js';

/** Account-level (authenticated, no tenant): list businesses, the add-business catalogue, create (owner only). */
export const accountBusinessRoutes = Router();
accountBusinessRoutes.get('/', h(c.mine));
accountBusinessRoutes.get('/catalog', h(c.catalog));
accountBusinessRoutes.post('/', validate({ body: v.createBusinessBody }), h(c.create));

/** Current business (tenant). */
export const businessRoutes = Router();
businessRoutes.get('/', h(c.current));
businessRoutes.patch('/', authorize(P.manage), validate({ body: v.updateBusinessBody }), h(c.update));
businessRoutes.patch('/settings', authorize(P.manage), validate({ body: v.updateSettingsBody }), h(c.updateSettings));
businessRoutes.get('/modules', h(c.modules));
businessRoutes.put('/modules/:key', authorize(P.modules), validate({ body: v.moduleToggleBody }), h(c.toggleModule));
