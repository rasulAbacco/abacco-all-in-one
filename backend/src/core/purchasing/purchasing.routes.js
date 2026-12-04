import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { idempotency } from '../../shared/middleware/idempotency.js';
import { purchasingController as c } from './purchasing.controller.js';
import { PURCHASING_PERMISSIONS as P } from './purchasing.permissions.js';
import * as v from './purchasing.validation.js';

const id = validate({ params: z.object({ id: z.string().uuid() }) });

export const purchasingRoutes = Router();
purchasingRoutes.get('/orders', authorize(P.view, P.manage), validate({ query: v.poListQuery }), h(c.list));
purchasingRoutes.get('/reorder', authorize(P.manage), validate({ query: v.reorderQuery }), h(c.reorderSuggestions));
purchasingRoutes.post('/reorder', authorize(P.manage), validate({ body: v.reorderBody }), h(c.createReorder));
purchasingRoutes.get('/orders/summary', authorize(P.view, P.manage), h(c.summary));
purchasingRoutes.post('/orders', authorize(P.manage), validate({ body: v.poBody }), h(c.create));
purchasingRoutes.get('/orders/:id', authorize(P.view, P.manage, P.receive), id, h(c.get));
purchasingRoutes.patch('/orders/:id', authorize(P.manage), id, validate({ body: v.poUpdate }), h(c.update));
purchasingRoutes.post('/orders/:id/status', authorize(P.manage, P.approve), id, validate({ body: v.poStatusBody }), h(c.status));
purchasingRoutes.post('/orders/:id/submit', authorize(P.manage), id, h(c.submit));
// Approve: the service also accepts a manager override token for users without the approve permission.
purchasingRoutes.post('/orders/:id/approve', authorize(P.manage, P.approve), id, h(c.approve));
purchasingRoutes.post('/orders/:id/send', authorize(P.manage, P.approve), id, h(c.send));
purchasingRoutes.post('/orders/:id/cancel', authorize(P.manage, P.approve), id, validate({ body: v.poReasonBody }), h(c.cancel));
purchasingRoutes.post('/orders/:id/close', authorize(P.manage, P.approve), id, validate({ body: v.poNoteBody }), h(c.close));
purchasingRoutes.post('/orders/:id/receive', authorize(P.receive), idempotency(), id, validate({ body: v.poReceiveBody }), h(c.receivePo));
purchasingRoutes.get('/receipts', authorize(P.view, P.receive), h(c.receipts));
purchasingRoutes.post('/receipts', authorize(P.receive), idempotency(), validate({ body: v.receiptBody }), h(c.receive));
