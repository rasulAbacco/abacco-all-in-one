import { taxService as s } from './tax.service.js';

export const taxController = {
  overview: async (req, res) => res.json(await s.overview(req.ctx)),
  createRate: async (req, res) => res.status(201).json(await s.createRate(req.ctx, req.valid.body)),
  updateRate: async (req, res) => res.json(await s.updateRate(req.ctx, req.params.id, req.valid.body)),
  createGroup: async (req, res) => res.status(201).json(await s.createGroup(req.ctx, req.valid.body)),
  releaseGroup: async (req, res) => res.json(await s.releaseGroup(req.ctx, req.params.id)),
  updateGroup: async (req, res) => res.json(await s.updateGroup(req.ctx, req.params.id, req.valid.body)),
};
