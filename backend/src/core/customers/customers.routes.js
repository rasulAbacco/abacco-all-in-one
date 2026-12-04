import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { customersController as c } from './customers.controller.js';
import { CUSTOMER_PERMISSIONS as P } from './customers.permissions.js';
import * as v from './customers.validation.js';

export const customersRoutes = Router();
customersRoutes.get('/', authorize(P.view), validate({ query: v.customerListQuery }), h(c.list));
customersRoutes.get('/lookup', authorize(P.view), validate({ query: v.lookupQuery }), h(c.lookup));
customersRoutes.get('/:id', authorize(P.view), h(c.get));
customersRoutes.post('/', authorize(P.manage), validate({ body: v.customerBody }), h(c.create));
customersRoutes.patch('/:id', authorize(P.manage), validate({ body: v.customerUpdate }), h(c.update));
customersRoutes.delete('/:id', authorize(P.manage), h(c.remove));
