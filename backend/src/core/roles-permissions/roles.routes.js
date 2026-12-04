import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { rolesController as c } from './roles.controller.js';
import { ROLE_PERMISSIONS as P } from './roles.permissions.js';
import * as v from './roles.validation.js';

export const rolesRoutes = Router();
rolesRoutes.get('/', authorize(P.view, P.manage), h(c.list));
rolesRoutes.get('/permissions', authorize(P.view, P.manage), h(c.catalogue));
rolesRoutes.post('/', authorize(P.manage), validate({ body: v.roleBody }), h(c.create));
rolesRoutes.patch('/:id', authorize(P.manage), validate({ body: v.roleUpdateBody }), h(c.update));
rolesRoutes.delete('/:id', authorize(P.manage), h(c.remove));

export const overridesRoutes = Router();
overridesRoutes.post('/', validate({ body: v.overrideRequestBody }), h(c.requestOverride));
overridesRoutes.post('/:id/approve', validate({ body: v.overrideApproveBody }), h(c.approveOverride));
