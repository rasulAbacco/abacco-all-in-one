import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { idempotency } from '../../../shared/middleware/idempotency.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { tipsController as c } from './tips.controller.js';
import * as v from './tips.validation.js';

export const tipsRoutes = Router();
tipsRoutes.get('/summary', authorize(P.tips, 'reports.staff.view'), validate({ query: v.summaryQuery }), h(c.summary));
tipsRoutes.get('/pool', authorize(P.tips), validate({ query: v.poolQuery }), h(c.preview));
tipsRoutes.get('/distributions', authorize(P.tips, 'reports.staff.view'), h(c.list));
tipsRoutes.get('/distributions/:id', authorize(P.tips, 'reports.staff.view'), validate({ params: z.object({ id: z.string().uuid() }) }), h(c.get));
tipsRoutes.post('/distributions', authorize(P.tips), idempotency(), validate({ body: v.distributeBody }), h(c.distribute));
