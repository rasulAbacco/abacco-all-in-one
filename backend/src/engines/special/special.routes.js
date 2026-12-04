import { Router } from 'express';
import { z } from 'zod';
import { queryBool } from '../../shared/utils/zod.js';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { idempotency } from '../../shared/middleware/idempotency.js';
import { roomsService as rooms, ROOM_STATUSES } from './hotel/rooms.service.js';
import { reservationsService as rsv } from './hotel/reservations.service.js';
import { foliosService as folios, FOLIO_KINDS } from './hotel/folios.service.js';
import { housekeepingService as hk } from './hotel/housekeeping.service.js';
import { licencesService as licences } from './liquor/licences.service.js';
import { routesService as routes, deliveriesService as deliveries } from './liquor/deliveries.service.js';
import { exciseService as excise } from './liquor/excise.service.js';

const uuid = z.string().uuid();
const date = z.string().date();
const cents = z.number().int().min(0).max(1e9);
const j = (fn, status = 200) => h(async (req, res) => res.status(status).json(await fn(req)));
const P = { room: 'hotel.room.manage', rsv: 'hotel.reservation.manage', desk: 'hotel.frontdesk.checkin', post: 'hotel.folio.post', hk: 'hotel.housekeeping.manage', lic: 'liquor.licence.manage', route: 'liquor.route.manage', dlv: 'liquor.delivery.manage', excise: 'liquor.excise.manage' };

// ── Hotel ──
export const roomRoutes = Router();
const typeBody = z.object({ name: z.string().trim().min(1).max(60), baseRateCents: cents, maxOccupancy: z.number().int().min(1).max(20).default(2), description: z.string().max(500).optional(), isActive: z.boolean().optional() });
const roomBody = z.object({ roomTypeId: uuid, number: z.string().trim().min(1).max(10), floor: z.string().max(10).optional(), features: z.array(z.string().max(40)).max(20).optional(), isActive: z.boolean().optional() });
roomRoutes.get('/types', authorize(P.room, P.rsv, P.desk), j((req) => rooms.types(req.ctx)));
roomRoutes.post('/types', authorize(P.room), validate({ body: typeBody }), j((req) => rooms.createType(req.ctx, req.valid.body), 201));
roomRoutes.patch('/types/:id', authorize(P.room), validate({ params: z.object({ id: uuid }), body: typeBody.partial() }), j((req) => rooms.updateType(req.ctx, req.params.id, req.valid.body)));
roomRoutes.get('/board', authorize(P.room, P.desk, P.hk), j((req) => rooms.board(req.ctx)));
roomRoutes.get('/', authorize(P.room, P.desk, P.hk), validate({ query: z.object({ status: z.enum(ROOM_STATUSES).optional(), roomTypeId: uuid.optional() }) }), j((req) => rooms.list(req.ctx, req.valid.query)));
roomRoutes.post('/', authorize(P.room), validate({ body: roomBody }), j((req) => rooms.create(req.ctx, req.valid.body), 201));
roomRoutes.patch('/:id', authorize(P.room, P.desk), validate({ params: z.object({ id: uuid }), body: roomBody.partial().omit({ roomTypeId: true }).extend({ status: z.enum(ROOM_STATUSES).optional() }) }), j((req) => rooms.update(req.ctx, req.params.id, req.valid.body)));

const rsvBody = z.object({
  roomTypeId: uuid, arrival: date, departure: date, guestName: z.string().trim().min(1).max(120), phone: z.string().max(30).optional(), email: z.string().email().max(160).optional(),
  customerId: uuid.optional(), adults: z.number().int().min(1).max(20).default(1), children: z.number().int().min(0).max(20).default(0), rateCents: cents.optional(),
  source: z.enum(['direct', 'phone', 'walk_in', 'website', 'ota', 'corporate']).default('direct'), notes: z.string().max(1000).optional(),
});
export const hotelReservationRoutes = Router();
hotelReservationRoutes.get('/availability', authorize(P.rsv, P.desk), validate({ query: z.object({ arrival: date, departure: date }) }), j((req) => rsv.availability(req.ctx, req.valid.query)));
hotelReservationRoutes.get('/front-desk', authorize(P.desk, P.rsv), validate({ query: z.object({ date: date.optional() }) }), j((req) => rsv.frontDesk(req.ctx, req.valid.query)));
hotelReservationRoutes.post('/night-audit', authorize(P.desk), idempotency(), validate({ body: z.object({ date: date.optional() }) }), j((req) => folios.nightAudit(req.ctx, req.valid.body)));
hotelReservationRoutes.get('/', authorize(P.rsv, P.desk), validate({ query: z.object({ date: date.optional(), status: z.enum(['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW']).optional() }) }), j((req) => rsv.list(req.ctx, req.valid.query)));
hotelReservationRoutes.post('/', authorize(P.rsv), idempotency(), validate({ body: rsvBody }), j((req) => rsv.create(req.ctx, req.valid.body), 201));
const idp = validate({ params: z.object({ id: uuid }) });
hotelReservationRoutes.get('/:id', authorize(P.rsv, P.desk), idp, j((req) => rsv.get(req.ctx, req.params.id)));
hotelReservationRoutes.patch('/:id', authorize(P.rsv), idp, validate({ body: rsvBody.partial() }), j((req) => rsv.update(req.ctx, req.params.id, req.valid.body)));
hotelReservationRoutes.post('/:id/cancel', authorize(P.rsv), idp, validate({ body: z.object({ reason: z.string().trim().min(2).max(200), noShow: z.boolean().default(false) }) }), j((req) => rsv.cancel(req.ctx, req.params.id, req.valid.body)));
hotelReservationRoutes.post('/:id/check-in', authorize(P.desk), idp, validate({ body: z.object({ roomId: uuid.optional() }) }), j((req) => rsv.checkIn(req.ctx, req.params.id, req.valid.body)));
hotelReservationRoutes.post('/:id/check-out', authorize(P.desk), authorize('orders.order.create'), idempotency(), idp, validate({ body: z.object({ registerId: uuid.optional() }) }), j((req) => rsv.checkOut(req.ctx, req.params.id, req.valid.body)));
hotelReservationRoutes.get('/:id/folio', authorize(P.desk, P.post), idp, j((req) => folios.get(req.ctx, req.params.id)));
hotelReservationRoutes.post('/:id/folio', authorize(P.post), idempotency(), idp, validate({ body: z.object({ kind: z.enum(FOLIO_KINDS), description: z.string().trim().min(2).max(160), amountCents: z.number().int().min(-1e8).max(1e8).refine((n) => n !== 0, 'Amount cannot be zero') }) }), j((req) => folios.post(req.ctx, req.params.id, req.valid.body), 201));

export const housekeepingRoutes = Router();
housekeepingRoutes.get('/', authorize(P.hk), validate({ query: z.object({ status: z.enum(['pending', 'in_progress', 'done', 'cancelled']).optional(), mine: queryBool.optional() }) }), j((req) => hk.list(req.ctx, req.valid.query)));
housekeepingRoutes.post('/', authorize(P.hk), validate({ body: z.object({ roomId: uuid, kind: z.enum(['clean', 'inspect', 'turndown', 'maintenance']).default('clean'), notes: z.string().max(500).optional(), assignedToId: uuid.optional() }) }), j((req) => hk.create(req.ctx, req.valid.body), 201));
housekeepingRoutes.patch('/:id', authorize(P.hk), idp, validate({ body: z.object({ status: z.enum(['pending', 'in_progress', 'done', 'cancelled']).optional(), assignedToId: uuid.nullable().optional(), notes: z.string().max(500).optional() }) }), j((req) => hk.update(req.ctx, req.params.id, req.valid.body)));

// ── Liquor wholesaler ──
const licBody = z.object({ holderType: z.enum(['business', 'customer']), customerId: uuid.optional(), number: z.string().trim().min(2).max(60), licenceType: z.string().trim().min(2).max(60), state: z.string().max(40).optional(), expiresOn: date, status: z.enum(['active', 'suspended', 'revoked']).optional() });
export const licenceRoutes = Router();
licenceRoutes.get('/', authorize(P.lic, 'customers.customer.view'), validate({ query: z.object({ customerId: uuid.optional(), expiringWithinDays: z.coerce.number().int().min(0).max(365).optional() }) }), j((req) => licences.list(req.ctx, req.valid.query)));
licenceRoutes.post('/', authorize(P.lic), validate({ body: licBody }), j((req) => licences.create(req.ctx, req.valid.body), 201));
licenceRoutes.patch('/:id', authorize(P.lic), idp, validate({ body: licBody.omit({ holderType: true, customerId: true }).partial() }), j((req) => licences.update(req.ctx, req.params.id, req.valid.body)));

const routeBody = z.object({ name: z.string().trim().min(1).max(60), dayOfWeek: z.number().int().min(0).max(6).nullable().optional(), driverId: uuid.nullable().optional(), isActive: z.boolean().optional() });
export const liquorRouteRoutes = Router();
liquorRouteRoutes.get('/', authorize(P.route, P.dlv), j((req) => routes.list(req.ctx)));
liquorRouteRoutes.post('/', authorize(P.route), validate({ body: routeBody }), j((req) => routes.create(req.ctx, req.valid.body), 201));
liquorRouteRoutes.patch('/:id', authorize(P.route), idp, validate({ body: routeBody.partial() }), j((req) => routes.update(req.ctx, req.params.id, req.valid.body)));

export const deliveryRoutes = Router();
deliveryRoutes.get('/', authorize(P.dlv), validate({ query: z.object({ date: date.optional(), status: z.enum(['scheduled', 'out_for_delivery', 'delivered', 'failed', 'cancelled']).optional(), routeId: uuid.optional() }) }), j((req) => deliveries.list(req.ctx, req.valid.query)));
deliveryRoutes.post('/', authorize(P.dlv), validate({ body: z.object({ orderId: uuid, routeId: uuid.optional(), scheduledOn: date }) }), j((req) => deliveries.create(req.ctx, req.valid.body), 201));
deliveryRoutes.post('/:id/status', authorize(P.dlv), idp, validate({ body: z.object({ status: z.enum(['scheduled', 'out_for_delivery', 'delivered', 'failed', 'cancelled']), routeId: uuid.optional(), scheduledOn: date.optional(), proof: z.object({ receivedBy: z.string().trim().max(120).optional(), licenceSighted: z.boolean().optional(), reason: z.string().max(300).optional(), notes: z.string().max(500).optional() }).optional() }) }), j((req) => deliveries.setStatus(req.ctx, req.params.id, req.valid.body)));

const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
export const exciseRoutes = Router();
exciseRoutes.get('/', authorize(P.excise), j((req) => excise.list(req.ctx)));
exciseRoutes.get('/preview', authorize(P.excise), validate({ query: z.object({ period }) }), j((req) => excise.preview(req.ctx, req.valid.query)));
exciseRoutes.post('/', authorize(P.excise), validate({ body: z.object({ period, state: z.string().max(40).optional() }) }), j((req) => excise.generate(req.ctx, req.valid.body), 201));
exciseRoutes.post('/:id/filed', authorize(P.excise), idp, j((req) => excise.markFiled(req.ctx, req.params.id)));
