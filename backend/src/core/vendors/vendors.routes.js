import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { vendorsController as c } from './vendors.controller.js';
import { VENDOR_PERMISSIONS as P } from './vendors.permissions.js';
import * as v from './vendors.validation.js';

export const vendorsRoutes = Router();
vendorsRoutes.get('/', authorize(P.view, P.manage), validate({ query: v.supplierListQuery }), h(c.list));
vendorsRoutes.get('/:id', authorize(P.view, P.manage), h(c.get));
vendorsRoutes.post('/', authorize(P.manage), validate({ body: v.supplierBody }), h(c.create));
vendorsRoutes.patch('/:id', authorize(P.manage), validate({ body: v.supplierUpdate }), h(c.update));
vendorsRoutes.delete('/:id', authorize(P.manage), h(c.remove));
