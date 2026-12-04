import { tipsService as s } from './tips.service.js';

export const tipsController = {
  summary: async (req, res) => res.json(await s.summary(req.ctx, req.valid.query)),
  preview: async (req, res) => res.json(await s.preview(req.ctx, req.valid.query)),
  distribute: async (req, res) => res.status(201).json(await s.distribute(req.ctx, req.valid.body)),
  list: async (req, res) => res.json(await s.list(req.ctx)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
};
