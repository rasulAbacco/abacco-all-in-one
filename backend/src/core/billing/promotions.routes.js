import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { promotionsController as c } from './promotions.controller.js';
import { PROMOTION_PERMISSIONS as P } from './promotions.permissions.js';
import * as v from './promotions.validation.js';

const id = validate({ params: z.object({ id: z.string().uuid() }) });
export const promotionsRoutes = Router();
promotionsRoutes.get('/current', authorize(P.sell, P.view, P.manage), h(c.current));
promotionsRoutes.get('/coupons', authorize(P.manage), h(c.coupons));
promotionsRoutes.get('/coupons/check', authorize(P.sell, P.manage), validate({ query: v.couponCheckQuery }), h(c.checkCoupon));
promotionsRoutes.post('/coupons', authorize(P.manage), validate({ body: v.couponBody }), h(c.createCoupon));
promotionsRoutes.patch('/coupons/:id', authorize(P.manage), id, validate({ body: v.couponUpdate }), h(c.updateCoupon));
promotionsRoutes.get('/', authorize(P.manage, P.view), validate({ query: v.promotionListQuery }), h(c.list));
promotionsRoutes.post('/', authorize(P.manage), validate({ body: v.promotionBody }), h(c.create));
promotionsRoutes.patch('/:id', authorize(P.manage), id, validate({ body: v.promotionUpdate }), h(c.update));
