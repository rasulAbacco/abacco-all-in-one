import { Router } from 'express';
import { z } from 'zod';
import { createAuthenticate } from '../shared/middleware/authenticate.js';
import { createTenant } from '../shared/middleware/tenant.js';
import { asyncHandler as h } from '../shared/middleware/asyncHandler.js';
import { validate } from '../shared/middleware/validate.js';
import { authorize } from '../shared/middleware/authorize.js';
import { planGuard } from '../shared/middleware/planGuard.js';
import { ForbiddenError } from '../shared/errors/index.js';
import { withTenant } from '../shared/db/transaction.js';
import { loadAuthUser } from '../core/auth/auth.service.js';
import { loadTenantContext } from '../core/businesses/tenantContext.service.js';
import { syncService } from './sync.service.js';

/**
 * Device Bridge / offline PWA sync API (/sync/v1). Uses the signed-in user's access token + X-Business-Id
 * (the Bridge forwards the cashier's token), so every offline sale is attributed and permission-checked.
 * X-Device-Id, when sent, must be an active device paired to this business.
 */
async function deviceCheck(req, _res, next) {
  try {
    const id = req.ctx.deviceId;
    if (!id) return next();
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ForbiddenError('Unknown device.', 'DEVICE_UNKNOWN');
    const d = await withTenant(req.ctx, (tx) => tx.device.findFirst({ where: { id, businessId: req.ctx.businessId, isActive: true } }));
    if (!d) throw new ForbiddenError('This device is not paired with the business.', 'DEVICE_UNKNOWN');
    next();
  } catch (err) { next(err); }
}

export function buildSyncApi() {
  const r = Router();
  r.use(createAuthenticate({ loadUser: loadAuthUser }), createTenant({ loadContext: loadTenantContext }), deviceCheck);
  r.get('/snapshot', planGuard({ sell: true }), authorize('catalog.product.view', 'orders.order.create'), h(async (req, res) => res.json(await syncService.snapshot(req.ctx))));
  r.get('/pull', planGuard({ sell: true }), authorize('catalog.product.view', 'orders.order.create'), validate({ query: z.object({ cursor: z.coerce.number().int().min(0).default(0), limit: z.coerce.number().int().min(1).max(1000).default(500) }) }), h(async (req, res) => res.json(await syncService.pull(req.ctx, req.valid.query))));
  r.post('/push', planGuard({ sell: true }), authorize('orders.order.create'), validate({ body: z.object({ mutations: z.array(z.object({ clientId: z.string().min(8).max(64), type: z.string().max(40), createdAt: z.string().datetime(), payload: z.record(z.any()) })).min(1).max(100) }) }), h(async (req, res) => res.json(await syncService.push(req.ctx, req.valid.body))));
  return r;
}
