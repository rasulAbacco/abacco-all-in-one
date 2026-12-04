import { vendorsService as s } from './vendors.service.js';

export const vendorsController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  remove: async (req, res) => res.json(await s.remove(req.ctx, req.params.id)),
};
