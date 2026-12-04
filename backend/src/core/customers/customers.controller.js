import { customersService as s } from './customers.service.js';

export const customersController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  lookup: async (req, res) => res.json(await s.lookup(req.ctx, req.valid.query.phone)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  remove: async (req, res) => res.json(await s.remove(req.ctx, req.params.id)),
};
