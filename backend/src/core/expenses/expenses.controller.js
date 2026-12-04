import { expensesService as s } from './expenses.service.js';

export const expensesController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  decide: async (req, res) => res.json(await s.decide(req.ctx, req.params.id, req.valid.body)),
  void: async (req, res) => res.json(await s.void(req.ctx, req.params.id, req.valid.body)),
  categories: async (req, res) => res.json(await s.categories(req.ctx)),
  createCategory: async (req, res) => res.status(201).json(await s.createCategory(req.ctx, req.valid.body)),
  updateCategory: async (req, res) => res.json(await s.updateCategory(req.ctx, req.params.id, req.valid.body)),
  summary: async (req, res) => res.json(await s.summary(req.ctx, req.valid.query)),
};
