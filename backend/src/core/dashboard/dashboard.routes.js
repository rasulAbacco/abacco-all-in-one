import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { dashboardService as s } from './dashboard.service.js';

export const dashboardRoutes = Router();
dashboardRoutes.get('/', authorize('dashboard.view'), h(async (req, res) => res.json(await s.get(req.ctx))));
