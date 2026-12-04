import { reservationsService as s } from './reservations.service.js';

export const reservationsController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  setStatus: async (req, res) => res.json(await s.setStatus(req.ctx, req.params.id, req.valid.body)),
  setDeposit: async (req, res) => res.json(await s.setDeposit(req.ctx, req.params.id, req.valid.body)),
  suggestTables: async (req, res) => res.json(await s.suggestTables(req.ctx, req.valid.query)),
};
