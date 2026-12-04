import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { reservationsController as c } from './reservations.controller.js';
import * as v from './reservations.validation.js';

const id = validate({ params: z.object({ id: z.string().uuid() }) });
export const reservationsRoutes = Router();
reservationsRoutes.get('/', authorize(P.reservations, P.tableView), validate({ query: v.listQuery }), h(c.list));
reservationsRoutes.get('/suggest-tables', authorize(P.reservations), validate({ query: v.suggestQuery }), h(c.suggestTables));
reservationsRoutes.get('/:id', authorize(P.reservations, P.tableView), id, h(c.get));
reservationsRoutes.post('/', authorize(P.reservations), validate({ body: v.reservationBody }), h(c.create));
reservationsRoutes.patch('/:id', authorize(P.reservations), id, validate({ body: v.reservationUpdate }), h(c.update));
reservationsRoutes.post('/:id/status', authorize(P.reservations), id, validate({ body: v.statusBody }), h(c.setStatus));
reservationsRoutes.post('/:id/deposit', authorize(P.reservations), id, validate({ body: v.depositBody }), h(c.setDeposit));
