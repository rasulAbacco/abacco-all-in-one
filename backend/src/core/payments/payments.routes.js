import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { idempotency } from '../../shared/middleware/idempotency.js';
import { moduleGuard } from '../../shared/middleware/moduleGuard.js';
import { paymentsController as c } from './payments.controller.js';
import { giftCardBody, voidBody, PAYMENT_METHODS } from '../orders/orders.validation.js';

export const paymentsRoutes = Router();
paymentsRoutes.get('/methods', h(c.methods));
paymentsRoutes.put('/methods/:method', authorize('settings.business.manage'), validate({ params: z.object({ method: z.enum(PAYMENT_METHODS) }), body: z.object({ label: z.string().max(40).optional(), isActive: z.boolean().optional(), provider: z.enum(['manual', 'stripe', 'square']).optional(), sortOrder: z.number().int().optional() }) }), h(c.updateMethod));
paymentsRoutes.post('/:id/tip', authorize('payments.tip.adjust', 'payments.payment.take'), validate({ body: z.object({ tipCents: z.number().int().min(0).max(1e9), reason: z.string().trim().max(200).optional() }) }), h(c.adjustTip));
paymentsRoutes.post('/:id/void', authorize('payments.payment.void'), validate({ body: voidBody }), h(c.voidPayment));
paymentsRoutes.get('/gift-cards', authorize('loyalty.giftcard.manage'), moduleGuard('loyalty'), validate({ query: z.object({ q: z.string().max(40).optional() }) }), h(c.giftCards));
paymentsRoutes.get('/gift-cards/:code', authorize('payments.payment.take'), h(c.giftCard));
paymentsRoutes.post('/gift-cards', authorize('loyalty.giftcard.manage'), moduleGuard('loyalty'), idempotency(), validate({ body: giftCardBody }), h(c.issueGiftCard));
