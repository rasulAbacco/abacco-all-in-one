import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { recipesController as c } from './recipes.controller.js';
import * as v from './recipes.validation.js';

export const recipesRoutes = Router();
recipesRoutes.get('/', authorize(P.recipes, 'reports.inventory.view'), h(c.list));
recipesRoutes.post('/prep-list', authorize(P.recipes, P.kdsView), validate({ body: v.prepListBody }), h(c.prepList));
recipesRoutes.get('/:productId', authorize(P.recipes, P.kdsView), validate({ params: v.productParams, query: v.getQuery }), h(c.get));
recipesRoutes.put('/:productId', authorize(P.recipes), validate({ params: v.productParams, body: v.recipeBody }), h(c.save));
