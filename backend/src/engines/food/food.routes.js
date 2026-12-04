import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { FOOD_PERMISSIONS as P } from './food.permissions.js';
import { wasteService } from './waste/waste.service.js';
import { deliveryService } from './delivery/delivery.service.js';
import { barService } from './bar/bar.service.js';
import { foodSafetyService } from './food-safety/foodSafety.service.js';
import { productionService } from './production/production.service.js';

const uuid = z.string().uuid();
const range = z.object({ from: z.string().date().optional(), to: z.string().date().optional(), kind: z.string().max(30).optional() });
const j = (fn, status = 200) => h(async (req, res) => res.status(status).json(await fn(req)));

export const wasteRoutes = Router();
wasteRoutes.get('/', authorize(P.waste, 'reports.inventory.view'), validate({ query: range }), j((req) => wasteService.list(req.ctx, req.valid.query)));
wasteRoutes.post('/', authorize(P.waste), validate({ body: z.object({ productId: uuid, quantity: z.number().positive().max(100000), reason: z.string().trim().min(2).max(200) }) }), j((req) => wasteService.log(req.ctx, req.valid.body), 201));

const channelBody = z.object({ name: z.string().trim().min(1).max(60), commissionRate: z.number().min(0).max(100).default(0), isActive: z.boolean().default(true) });
export const deliveryRoutes = Router();
deliveryRoutes.get('/channels', authorize(P.delivery, 'orders.order.create'), j((req) => deliveryService.channels(req.ctx)));
deliveryRoutes.post('/channels', authorize(P.delivery), validate({ body: channelBody }), j((req) => deliveryService.create(req.ctx, req.valid.body), 201));
deliveryRoutes.patch('/channels/:id', authorize(P.delivery), validate({ body: channelBody.partial() }), j((req) => deliveryService.update(req.ctx, req.params.id, req.valid.body)));
deliveryRoutes.get('/report', authorize(P.delivery, 'reports.sales.view'), validate({ query: range }), j((req) => deliveryService.report(req.ctx, req.valid.query)));

export const tabsRoutes = Router();
tabsRoutes.get('/', authorize('orders.order.view'), j((req) => barService.tabs(req.ctx)));
tabsRoutes.post('/', authorize('orders.order.create'), validate({ body: z.object({ name: z.string().trim().min(1).max(60), customerId: uuid.optional(), cardLast4: z.string().regex(/^\d{4}$/).optional(), preauthCents: z.number().int().min(0).optional() }) }), j((req) => barService.openTab(req.ctx, req.valid.body), 201));

export const idCheckRoutes = Router();
idCheckRoutes.get('/', authorize(P.idCheck, 'audit.log.view'), j((req) => barService.idChecks(req.ctx)));
idCheckRoutes.post('/', authorize(P.idCheck, 'orders.order.create'), validate({ body: z.object({ orderId: uuid.optional(), method: z.enum(['visual', 'scan', 'manual']).default('visual'), birthYear: z.number().int().min(1900).max(2100).optional(), passed: z.boolean(), note: z.string().max(200).optional() }) }), j((req) => barService.idCheck(req.ctx, req.valid.body), 201));

export const safetyRoutes = Router();
safetyRoutes.get('/', authorize(P.safety), validate({ query: range }), j((req) => foodSafetyService.list(req.ctx, req.valid.query)));
safetyRoutes.post('/', authorize(P.safety), validate({ body: z.object({ kind: z.enum(['fridge', 'freezer', 'hot_holding', 'cooking', 'cooling', 'cleaning', 'delivery', 'other']), subject: z.string().trim().min(1).max(120), reading: z.number().min(-100).max(1000).optional(), unit: z.string().max(4).optional(), passed: z.boolean().optional(), correctiveAction: z.string().max(300).optional() }) }), j((req) => foodSafetyService.log(req.ctx, req.valid.body), 201));

export const productionRoutes = Router();
productionRoutes.get('/', authorize(P.production), j((req) => productionService.list(req.ctx)));
productionRoutes.post('/', authorize(P.production), validate({ body: z.object({ productId: uuid, quantity: z.number().positive().max(100000), expiresAt: z.string().date().optional(), notes: z.string().max(300).optional() }) }), j((req) => productionService.create(req.ctx, req.valid.body), 201));
