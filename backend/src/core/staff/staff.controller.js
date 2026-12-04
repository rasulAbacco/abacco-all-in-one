import { staffService as s } from './staff.service.js';

const q = (req) => req.valid?.query || {};
const b = (req) => req.valid?.body || {};
export const staffController = {
  list: async (req, res) => res.json(await s.list(req.ctx, q(req))),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, b(req))),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, b(req))),
  status: async (req, res) => res.json(await s.status(req.ctx)),
  clockIn: async (req, res) => res.status(201).json(await s.clockIn(req.ctx, b(req))),
  clockOut: async (req, res) => res.json(await s.clockOut(req.ctx, b(req))),
  breakToggle: async (req, res) => res.json(await s.breakToggle(req.ctx, b(req))),
  entries: async (req, res) => res.json(await s.entries(req.ctx, q(req))),
  updateEntry: async (req, res) => res.json(await s.updateEntry(req.ctx, req.params.id, b(req))),
  timesheet: async (req, res) => res.json(await s.timesheet(req.ctx, q(req))),
  shifts: async (req, res) => res.json(await s.shifts(req.ctx, q(req))),
  createShift: async (req, res) => res.status(201).json(await s.createShift(req.ctx, b(req))),
  updateShift: async (req, res) => res.json(await s.updateShift(req.ctx, req.params.id, b(req))),
  leaves: async (req, res) => res.json(await s.leaves(req.ctx, q(req))),
  requestLeave: async (req, res) => res.status(201).json(await s.requestLeave(req.ctx, b(req))),
  decideLeave: async (req, res) => res.json(await s.decideLeave(req.ctx, req.params.id, b(req))),
};
