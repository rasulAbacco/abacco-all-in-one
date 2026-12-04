import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { validate } from '../../shared/middleware/validate.js';
import { notificationsController as c } from './notifications.controller.js';
import { markReadBody, notificationsQuery } from './notifications.validation.js';

export const notificationsRoutes = Router();
notificationsRoutes.get('/', validate({ query: notificationsQuery }), h(c.list));
notificationsRoutes.get('/unread-count', h(c.unread));
notificationsRoutes.post('/read', validate({ body: markReadBody }), h(c.markRead));
