import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { waitlistController as c } from './waitlist.controller.js';
import * as v from './waitlist.validation.js';

const id = validate({ params: z.object({ id: z.string().uuid() }) });
export const waitlistRoutes = Router();
waitlistRoutes.get('/', authorize(P.reservations, P.tableManage), validate({ query: v.listQuery }), h(c.list));
waitlistRoutes.post('/', authorize(P.reservations, P.tableManage), validate({ body: v.waitlistBody }), h(c.add));
waitlistRoutes.patch('/:id', authorize(P.reservations, P.tableManage), id, validate({ body: v.waitlistUpdate }), h(c.update));
waitlistRoutes.post('/:id/status', authorize(P.reservations, P.tableManage), id, validate({ body: v.statusBody }), h(c.setStatus));
waitlistRoutes.post('/:id/seat', authorize(P.tableManage), authorize('orders.order.create'), id, validate({ body: v.seatBody }), h(c.seat));
