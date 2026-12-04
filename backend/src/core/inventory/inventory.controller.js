import { inventoryService as s } from './inventory.service.js';

export const inventoryController = {
  levels: async (req, res) => res.json(await s.levels(req.ctx, req.valid.query)),
  movements: async (req, res) => res.json(await s.movements(req.ctx, req.valid.query)),
  adjust: async (req, res) => res.status(201).json(await s.adjust(req.ctx, req.valid.body)),
  batches: async (req, res) => res.json(await s.batches(req.ctx, req.valid.query.productId)),
  counts: async (req, res) => res.json(await s.counts(req.ctx)),
  createCount: async (req, res) => res.status(201).json(await s.createCount(req.ctx, req.valid.body)),
  postCount: async (req, res) => res.json(await s.postCount(req.ctx, req.params.id)),
};
