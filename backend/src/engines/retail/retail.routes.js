import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { priceLabelsService as labels } from './price-labels/priceLabels.service.js';
import { pickingService as picking } from './picking/picking.service.js';
import { serviceJobsService as jobs } from './service-jobs/serviceJobs.service.js';
import { tradeInsService as tradeIns } from './trade-ins/tradeIns.service.js';
import { produceService as produce } from './produce/produce.service.js';
import { retailReportsService as reports } from './retail-reports/retailReports.service.js';
import { marketplaceService as marketplace, PROVIDERS } from './marketplace/marketplace.service.js';
import { lineInput } from '../../core/orders/orders.validation.js';

const uuid = z.string().uuid();
const range = z.object({ from: z.string().date().optional(), to: z.string().date().optional() });
const j = (fn, status = 200) => h(async (req, res) => res.status(status).json(await fn(req)));
const P = { labels: 'retail.label.manage', picking: 'retail.picking.manage', service: 'retail.service.manage', tradeIn: 'retail.tradein.manage', produce: 'retail.produce.log' };

export const priceLabelRoutes = Router();
priceLabelRoutes.get('/', authorize(P.labels), j((req) => labels.list(req.ctx)));
priceLabelRoutes.post('/', authorize(P.labels), validate({ body: z.object({ effectiveAt: z.string().datetime().optional(), lines: z.array(z.object({ productId: uuid, newPriceCents: z.number().int().min(0).max(1e9) })).min(1).max(2000) }) }), j((req) => labels.create(req.ctx, req.valid.body), 201));
priceLabelRoutes.post('/:id/apply', authorize(P.labels), authorize('catalog.product.manage'), j((req) => labels.apply(req.ctx, req.params.id)));
priceLabelRoutes.post('/:id/cancel', authorize(P.labels), j((req) => labels.cancel(req.ctx, req.params.id)));
priceLabelRoutes.post('/labels', authorize(P.labels, 'catalog.product.view'), validate({ body: z.object({ productIds: z.array(uuid).min(1).max(500) }) }), j((req) => labels.labels(req.ctx, req.valid.body)));

export const pickingRoutes = Router();
pickingRoutes.get('/', authorize(P.picking), validate({ query: z.object({ status: z.string().max(20).optional() }) }), j((req) => picking.list(req.ctx, req.valid.query)));
pickingRoutes.post('/', authorize(P.picking), validate({ body: z.object({ orderId: uuid }) }), j((req) => picking.create(req.ctx, req.valid.body), 201));
pickingRoutes.post('/:id/pick', authorize(P.picking), validate({ body: z.object({ orderLineId: uuid, pickedQty: z.number().min(0), substitute: z.string().max(120).optional() }) }), j((req) => picking.pick(req.ctx, req.params.id, req.valid.body)));
pickingRoutes.post('/:id/complete', authorize(P.picking), j((req) => picking.complete(req.ctx, req.params.id)));
pickingRoutes.post('/:id/handover', authorize(P.picking), j((req) => picking.handover(req.ctx, req.params.id)));

export const marketplaceRoutes = Router();
marketplaceRoutes.get('/', authorize('settings.business.manage', P.picking), j((req) => marketplace.list(req.ctx)));
marketplaceRoutes.post('/', authorize('settings.business.manage'), validate({ body: z.object({ provider: z.enum(Object.keys(PROVIDERS)), name: z.string().trim().min(2).max(60), commissionRate: z.number().min(0).max(100).optional() }) }), j((req) => marketplace.create(req.ctx, req.valid.body), 201));
marketplaceRoutes.patch('/:id', authorize('settings.business.manage'), validate({ body: z.object({ isActive: z.boolean().optional(), commissionRate: z.number().min(0).max(100).optional(), rotateSecret: z.boolean().optional() }) }), j((req) => marketplace.update(req.ctx, req.params.id, req.valid.body)));

const jobBody = z.object({ customerId: uuid.nullable().optional(), customerName: z.string().max(120).optional(), title: z.string().trim().min(2).max(120), description: z.string().max(2000).optional(), quoteCents: z.number().int().min(0).default(0), dueAt: z.string().datetime().optional(), assignedToId: uuid.optional() });
export const serviceJobRoutes = Router();
serviceJobRoutes.get('/', authorize(P.service), validate({ query: z.object({ status: z.string().max(20).optional() }) }), j((req) => jobs.list(req.ctx, req.valid.query)));
serviceJobRoutes.post('/', authorize(P.service), validate({ body: jobBody }), j((req) => jobs.create(req.ctx, req.valid.body), 201));
serviceJobRoutes.patch('/:id', authorize(P.service), validate({ body: jobBody.partial().extend({ status: z.enum(['received', 'in_progress', 'waiting_parts', 'ready', 'cancelled']).optional() }) }), j((req) => jobs.update(req.ctx, req.params.id, req.valid.body)));
serviceJobRoutes.post('/:id/bill', authorize(P.service), authorize('orders.order.create'), validate({ body: z.object({ lines: z.array(lineInput).max(50).default([]), registerId: uuid.optional() }) }), j((req) => jobs.bill(req.ctx, req.params.id, req.valid.body), 201));

export const tradeInRoutes = Router();
tradeInRoutes.get('/', authorize(P.tradeIn), j((req) => tradeIns.list(req.ctx)));
tradeInRoutes.post('/', authorize(P.tradeIn), validate({ body: z.object({ customerId: uuid.optional(), itemDescription: z.string().trim().min(2).max(200), condition: z.enum(['new', 'like_new', 'good', 'fair', 'poor']), creditCents: z.number().int().min(0).max(1e7), productId: uuid.optional(), resalePriceCents: z.number().int().min(0).optional() }) }), j((req) => tradeIns.accept(req.ctx, req.valid.body), 201));

export const produceRoutes = Router();
produceRoutes.get('/', authorize(P.produce), j((req) => produce.logs(req.ctx)));
produceRoutes.get('/report', authorize(P.produce, 'reports.inventory.view'), validate({ query: range }), j((req) => produce.report(req.ctx, req.valid.query)));
produceRoutes.post('/receive', authorize(P.produce), validate({ body: z.object({ productId: uuid, quantity: z.number().positive().max(1e6), costCents: z.number().int().min(0), grade: z.string().max(10).optional(), origin: z.string().max(60).optional(), supplierId: uuid.optional() }) }), j((req) => produce.receive(req.ctx, req.valid.body), 201));
produceRoutes.post('/spoilage', authorize(P.produce), validate({ body: z.object({ productId: uuid, quantity: z.number().positive().max(1e6), reason: z.string().trim().min(2).max(200) }) }), j((req) => produce.spoil(req.ctx, req.valid.body), 201));

export const retailReportRoutes = Router();
retailReportRoutes.get('/lanes', authorize('reports.staff.view', 'reports.sales.view'), validate({ query: range }), j((req) => reports.lanes(req.ctx, req.valid.query)));
retailReportRoutes.get('/daily', authorize('reports.sales.view'), validate({ query: z.object({ date: z.string().date().optional() }) }), j((req) => reports.daily(req.ctx, req.valid.query)));
