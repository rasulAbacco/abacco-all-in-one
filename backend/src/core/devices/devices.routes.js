import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { authLimiter } from '../../shared/middleware/rateLimiter.js';
import { devicesService as s, verifyDeviceToken } from './devices.service.js';

const MANAGE = 'devices.device.manage';
const KINDS = ['pos', 'kds', 'bridge', 'kiosk', 'customer_display', 'handheld'];
export const devicesRoutes = Router();
devicesRoutes.get('/', authorize(MANAGE), h(async (req, res) => res.json(await s.list(req.ctx))));
devicesRoutes.post('/', authorize(MANAGE), validate({ body: z.object({ name: z.string().trim().min(1).max(60), kind: z.enum(KINDS).default('pos'), settings: z.record(z.any()).default({}) }) }), h(async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body))));
devicesRoutes.post('/:id/pairing-code', authorize(MANAGE), h(async (req, res) => res.json(await s.newPairingCode(req.ctx, req.params.id))));
devicesRoutes.patch('/:id', authorize(MANAGE), validate({ body: z.object({ name: z.string().trim().min(1).max(60).optional(), settings: z.record(z.any()).optional(), isActive: z.literal(false).optional() }) }), h(async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body))));

/** Public device routes (no user session): pairing and heartbeat with a device token. */
export const devicePublicRoutes = Router();
devicePublicRoutes.post('/pair', authLimiter, validate({ body: z.object({ code: z.string().trim().length(8), publicKey: z.string().max(2000).optional(), appVersion: z.string().max(30).optional() }) }), h(async (req, res) => res.json(await s.pair(req.valid.body))));
devicePublicRoutes.post('/heartbeat', h(async (req, res) => {
  const device = await verifyDeviceToken((req.get('authorization') || '').replace(/^Bearer /, ''));
  await s.heartbeat(device, { appVersion: String(req.body?.appVersion || '').slice(0, 30), printers: Array.isArray(req.body?.printers) ? req.body.printers.slice(0, 20) : [] });
  res.json({ data: { ok: true, serverTime: new Date().toISOString() } });
}));
