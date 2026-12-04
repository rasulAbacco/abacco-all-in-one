import { waitlistService as s } from './waitlist.service.js';

export const waitlistController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  add: async (req, res) => res.status(201).json(await s.add(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  setStatus: async (req, res) => res.json(await s.setStatus(req.ctx, req.params.id, req.valid.body)),
  seat: async (req, res) => res.status(201).json(await s.seat(req.ctx, req.params.id, req.valid.body)),
};
