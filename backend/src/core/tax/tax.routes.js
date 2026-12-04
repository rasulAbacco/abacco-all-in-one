import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { taxController as c } from './tax.controller.js';
import { TAX_PERMISSIONS as P } from './tax.permissions.js';
import * as v from './tax.validation.js';

export const taxRoutes = Router();
taxRoutes.get('/', h(c.overview));
taxRoutes.post('/rates', authorize(P.manage), validate({ body: v.taxRateCreate }), h(c.createRate));
taxRoutes.patch('/rates/:id', authorize(P.manage), validate({ body: v.taxRateUpdate }), h(c.updateRate));
taxRoutes.post('/groups', authorize(P.manage), validate({ body: v.taxGroupBody }), h(c.createGroup));
taxRoutes.patch('/groups/:id', authorize(P.manage), validate({ body: v.taxGroupUpdate }), h(c.updateGroup));
taxRoutes.post('/groups/:id/release-items', authorize(P.manage), validate({ params: z.object({ id: z.string().uuid() }) }), h(c.releaseGroup));
