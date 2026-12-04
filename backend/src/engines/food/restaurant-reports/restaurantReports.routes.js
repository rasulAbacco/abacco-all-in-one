import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { restaurantReportsController as c } from './restaurantReports.controller.js';
import { rangeQuery } from './restaurantReports.validation.js';

export const restaurantReportsRoutes = Router();
restaurantReportsRoutes.get('/summary', authorize(P.reports, 'reports.sales.view'), validate({ query: rangeQuery }), h(c.summary));
restaurantReportsRoutes.get('/menu-engineering', authorize(P.reports, 'reports.sales.view'), validate({ query: rangeQuery }), h(c.menuEngineering));
restaurantReportsRoutes.get('/food-cost', authorize(P.reports, 'reports.inventory.view'), validate({ query: rangeQuery }), h(c.foodCost));
