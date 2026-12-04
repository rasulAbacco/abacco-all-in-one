import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { moduleGuard } from '../../shared/middleware/moduleGuard.js';
import { staffController as c } from './staff.controller.js';
import { STAFF_PERMISSIONS as P } from './staff.permissions.js';
import * as v from './staff.validation.js';

export const staffRoutes = Router();
// time clock (any staff with the clock permission)
staffRoutes.get('/time/status', authorize(P.clock), h(c.status));
staffRoutes.post('/time/clock-in', authorize(P.clock), validate({ body: v.clockBody }), h(c.clockIn));
staffRoutes.post('/time/clock-out', authorize(P.clock), validate({ body: v.clockBody }), h(c.clockOut));
staffRoutes.post('/time/break', authorize(P.clock), validate({ body: v.clockBody }), h(c.breakToggle));
staffRoutes.get('/time/entries', authorize(P.time, P.view), validate({ query: v.rangeQuery }), h(c.entries));
staffRoutes.patch('/time/entries/:id', authorize(P.time), validate({ body: v.timeEntryUpdate }), h(c.updateEntry));
staffRoutes.get('/timesheet', authorize(P.time, 'reports.staff.view'), validate({ query: v.rangeQuery }), h(c.timesheet));
// shifts & leave
staffRoutes.get('/shifts', moduleGuard('shifts'), authorize(P.view, P.shifts, P.clock), validate({ query: v.rangeQuery }), h(c.shifts));
staffRoutes.post('/shifts', moduleGuard('shifts'), authorize(P.shifts), validate({ body: v.shiftBody }), h(c.createShift));
staffRoutes.patch('/shifts/:id', moduleGuard('shifts'), authorize(P.shifts), validate({ body: v.shiftUpdate }), h(c.updateShift));
staffRoutes.get('/leave', moduleGuard('shifts'), authorize(P.leaveRequest, P.leaveApprove), validate({ query: z.object({ status: z.string().max(20).optional(), staffId: z.string().uuid().optional() }) }), h(c.leaves));
staffRoutes.post('/leave', moduleGuard('shifts'), authorize(P.leaveRequest, P.leaveApprove), validate({ body: v.leaveBody }), h(c.requestLeave));
staffRoutes.post('/leave/:id/decision', moduleGuard('shifts'), authorize(P.leaveApprove), validate({ body: v.leaveDecision }), h(c.decideLeave));
// profiles
staffRoutes.get('/', authorize(P.view, P.manage), validate({ query: v.staffListQuery }), h(c.list));
staffRoutes.post('/', authorize(P.manage), validate({ body: v.staffBody }), h(c.create));
staffRoutes.get('/:id', authorize(P.view, P.manage), h(c.get));
staffRoutes.patch('/:id', authorize(P.manage), validate({ body: v.staffUpdate }), h(c.update));
