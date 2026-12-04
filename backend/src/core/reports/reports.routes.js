import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { reportsController as c } from './reports.controller.js';
import { REPORT_PERMISSIONS as P } from './reports.permissions.js';
import { rangeQuery } from './reports.validation.js';
import { z } from 'zod';
import { moduleGuard } from '../../shared/middleware/moduleGuard.js';

export const reportsRoutes = Router();
const vq = validate({ query: rangeQuery });
reportsRoutes.get('/sales', authorize(P.sales), vq, h(c.sales));
reportsRoutes.get('/products', authorize(P.sales), vq, h(c.products));
reportsRoutes.get('/staff', authorize(P.staff), vq, h(c.staff));
reportsRoutes.get('/tax', authorize(P.finance, P.sales), vq, h(c.tax));
reportsRoutes.get('/inventory', authorize(P.inventory), vq, h(c.inventory));
reportsRoutes.get('/profit-loss', authorize(P.finance), vq, h(c.profitLoss));

// Advanced analytics (plan module `advancedReports`).
const analyticsQuery = z.object({ from: z.string().date().optional(), to: z.string().date().optional(), slowDays: z.coerce.number().int().min(7).max(365).default(30) });
reportsRoutes.get('/advanced', moduleGuard('advancedReports'), authorize(P.sales), validate({ query: analyticsQuery }), h(c.advanced));
