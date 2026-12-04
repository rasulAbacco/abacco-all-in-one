import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { integrationsController as c } from './integrations.controller.js';

/** Integration Hub (plan module `integrations`): connection status and the accounting export. */
export const integrationsRoutes = Router();
integrationsRoutes.get('/', authorize('integrations.manage', 'settings.business.manage'), h(c.status));
integrationsRoutes.get('/accounting-export', authorize('integrations.manage', 'reports.export', 'reports.finance.view'), validate({ query: z.object({ from: z.string().date().optional(), to: z.string().date().optional(), format: z.enum(['csv', 'json']).default('csv') }) }), h(c.accountingExport));
