import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { idempotency } from '../../shared/middleware/idempotency.js';
import { cashController as c } from './cash.controller.js';
import { CASH_PERMISSIONS as P } from './cash.permissions.js';
import * as v from './cash.validation.js';

export const cashRoutes = Router();
cashRoutes.get('/registers', h(c.registers));
cashRoutes.post('/registers', authorize(P.registers), validate({ body: v.registerBody }), h(c.createRegister));
cashRoutes.patch('/registers/:id', authorize(P.registers), validate({ body: v.registerBody.partial() }), h(c.updateRegister));
cashRoutes.get('/sessions', authorize(P.view, P.close), validate({ query: v.sessionsQuery }), h(c.sessions));
cashRoutes.get('/sessions/current', validate({ query: v.currentQuery }), h(c.current));
cashRoutes.post('/sessions', authorize(P.open), idempotency(), validate({ body: v.openBody }), h(c.open));
cashRoutes.get('/sessions/:id/report', authorize(P.view, P.close), h(c.report));
cashRoutes.post('/sessions/:id/movements', authorize(P.movement), idempotency(), validate({ body: v.movementBody }), h(c.movement));
cashRoutes.post('/sessions/:id/close', authorize(P.close), idempotency(), validate({ body: v.closeBody }), h(c.close));
