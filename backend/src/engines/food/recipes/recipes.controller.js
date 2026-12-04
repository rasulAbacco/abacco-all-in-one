import { recipesService as s } from './recipes.service.js';

export const recipesController = {
  list: async (req, res) => res.json(await s.list(req.ctx)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.productId, req.valid.query.variantId)),
  save: async (req, res) => res.json(await s.save(req.ctx, req.params.productId, req.valid.body)),
  prepList: async (req, res) => res.json(await s.prepList(req.ctx, req.valid.body)),
};
