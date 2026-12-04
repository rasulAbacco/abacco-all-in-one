import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { auditController } from './audit.controller.js';
import { AUDIT_PERMISSIONS as P } from './audit.permissions.js';
import { auditListQuery } from './audit.validation.js';

export const auditRoutes = Router();
auditRoutes.get('/', authorize(P.view), validate({ query: auditListQuery }), h(auditController.list));
