import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { idempotency } from '../../shared/middleware/idempotency.js';
import { inventoryController as c } from './inventory.controller.js';
import { INVENTORY_PERMISSIONS as P } from './inventory.permissions.js';
import * as v from './inventory.validation.js';

export const inventoryRoutes = Router();
inventoryRoutes.get('/levels', authorize(P.view), validate({ query: v.levelsQuery }), h(c.levels));
inventoryRoutes.get('/movements', authorize(P.view), validate({ query: v.movementsQuery }), h(c.movements));
inventoryRoutes.post('/adjustments', authorize(P.adjust), idempotency(), validate({ body: v.adjustBody }), h(c.adjust));
inventoryRoutes.get('/batches', authorize(P.view), validate({ query: v.batchesQuery }), h(c.batches));
inventoryRoutes.get('/counts', authorize(P.count), h(c.counts));
inventoryRoutes.post('/counts', authorize(P.count), validate({ body: v.countBody }), h(c.createCount));
inventoryRoutes.post('/counts/:id/post', authorize(P.count), h(c.postCount));
