import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { listQuery } from '../../shared/utils/pagination.js';
import { invoicesService as s } from './invoices.service.js';

const VIEW = 'orders.order.view';
export const invoicesRoutes = Router();
invoicesRoutes.get('/', authorize(VIEW), validate({ query: listQuery.extend({ from: z.string().optional(), to: z.string().optional() }) }), h(async (req, res) => res.json(await s.list(req.ctx, req.valid.query))));
invoicesRoutes.get('/:id', authorize(VIEW), h(async (req, res) => res.json(await s.get(req.ctx, req.params.id))));
invoicesRoutes.post('/:id/send', authorize(VIEW), validate({ body: z.object({ email: z.string().email() }) }), h(async (req, res) => res.json(await s.send(req.ctx, req.params.id, req.valid.body))));
