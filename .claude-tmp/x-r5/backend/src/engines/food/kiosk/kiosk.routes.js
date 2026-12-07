import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { moduleGuard } from '../../../shared/middleware/moduleGuard.js';
import { planGuard } from '../../../shared/middleware/planGuard.js';
import { publicIpLimiter, publicOrderLimiter, publicReadLimiter } from '../../../shared/middleware/rateLimiter.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { selfOrderAuth } from './kiosk.auth.js';
import { kioskController as c } from './kiosk.controller.js';
import * as v from './kiosk.validation.js';

/**
 * Public self-order API (/api/v1/self-order): kiosk device token or table QR code, never a staff token.
 * Rate limited per IP before the credential check and per kiosk / table after it. Selling is allowed in the
 * plan's sell-only state, like the POS.
 */
export const selfOrderRoutes = Router();
selfOrderRoutes.use(publicIpLimiter, selfOrderAuth(), planGuard({ sell: true }), moduleGuard('kiosk'));
selfOrderRoutes.get('/session', publicReadLimiter, h(c.session));
selfOrderRoutes.get('/menu', publicReadLimiter, h(c.menu));
selfOrderRoutes.post('/orders', publicOrderLimiter, validate({ body: v.placeOrderBody }), h(c.placeOrder));
selfOrderRoutes.get('/orders/:orderId', publicReadLimiter, validate({ params: v.orderParams }), h(c.orderStatus));
// Card at the kiosk: start on the reader, poll (the server asks the provider), cancel / switch to the counter, test tap.
selfOrderRoutes.post('/orders/:orderId/payment', publicOrderLimiter, validate({ params: v.orderParams, body: v.startPaymentBody }), h(c.startPayment));
selfOrderRoutes.get('/orders/:orderId/payment', publicReadLimiter, validate({ params: v.orderParams }), h(c.paymentStatus));
selfOrderRoutes.post('/orders/:orderId/payment/cancel', publicOrderLimiter, validate({ params: v.orderParams, body: v.cancelPaymentBody }), h(c.cancelPayment));
selfOrderRoutes.post('/orders/:orderId/payment/claim', publicOrderLimiter, validate({ params: v.orderParams }), h(c.claimUpi));
selfOrderRoutes.post('/orders/:orderId/payment/simulate', publicOrderLimiter, validate({ params: v.orderParams }), h(c.simulateTap));
selfOrderRoutes.post('/table/request', publicOrderLimiter, validate({ body: v.tableRequestBody }), h(c.tableRequest));

/** Back office (/api/v1/food/kiosk): printable table QR codes. Kiosk devices are added in Settings → Devices (kind kiosk). */
export const kioskAdminRoutes = Router();
kioskAdminRoutes.get('/qr-codes', authorize(P.settings, 'settings.business.manage'), validate({ query: v.qrQuery }), h(c.qrCodes));
kioskAdminRoutes.post('/qr-codes/rotate', authorize(P.settings, 'settings.business.manage'), validate({ query: v.qrQuery }), h(c.rotateQr));
