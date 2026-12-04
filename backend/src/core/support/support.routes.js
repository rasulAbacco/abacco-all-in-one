import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { supportService as s } from './support.service.js';

export const supportRoutes = Router();
supportRoutes.get('/announcements', h(async (req, res) => res.json(await s.announcements(req.ctx))));
supportRoutes.get('/tickets', authorize('settings.business.manage', 'subscription.manage'), h(async (req, res) => res.json(await s.tickets(req.ctx))));
supportRoutes.get('/tickets/:id', authorize('settings.business.manage', 'subscription.manage'), h(async (req, res) => res.json(await s.ticket(req.ctx, req.params.id))));
supportRoutes.post('/tickets', authorize('settings.business.manage', 'subscription.manage'), validate({ body: z.object({ subject: z.string().trim().min(3).max(150), body: z.string().trim().min(3).max(5000), priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal') }) }), h(async (req, res) => res.status(201).json(await s.open(req.ctx, req.valid.body))));
supportRoutes.post('/tickets/:id/messages', authorize('settings.business.manage', 'subscription.manage'), validate({ body: z.object({ body: z.string().trim().min(1).max(5000) }) }), h(async (req, res) => res.status(201).json(await s.reply(req.ctx, req.params.id, req.valid.body))));
