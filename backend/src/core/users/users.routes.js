import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { usersController as c } from './users.controller.js';
import { USER_PERMISSIONS as P } from './users.permissions.js';
import * as v from './users.validation.js';

export const usersRoutes = Router();
usersRoutes.get('/', authorize(P.view, P.manage), h(c.list));
usersRoutes.post('/', authorize(P.manage), validate({ body: v.createUserBody }), h(c.create));
usersRoutes.patch('/:id', authorize(P.manage), validate({ body: v.updateUserBody }), h(c.update));
usersRoutes.post('/:id/status', authorize(P.manage), validate({ body: v.userStatusBody }), h(c.setStatus));
usersRoutes.post('/:id/reset-password', authorize(P.manage), validate({ body: v.resetUserPasswordBody }), h(c.resetPassword));
usersRoutes.post('/:id/unlock', authorize(P.manage), h(c.unlock));
usersRoutes.post('/:id/sign-out', authorize(P.manage), h(c.signOut));
usersRoutes.post('/:id/access', authorize(P.manage), validate({ body: v.grantAccessBody }), h(c.grantAccess));
