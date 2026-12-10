import { catalogService as s } from './catalog.service.js';
import { catalogSampleService as sample } from './catalog.sample.service.js';

export const catalogController = {
  categories: async (req, res) => res.json(await s.categories(req.ctx)),
  createCategory: async (req, res) => res.status(201).json(await s.createCategory(req.ctx, req.valid.body)),
  updateCategory: async (req, res) => res.json(await s.updateCategory(req.ctx, req.params.id, req.valid.body)),
  removeCategory: async (req, res) => res.json(await s.removeCategory(req.ctx, req.params.id)),
  units: async (req, res) => res.json(await s.units(req.ctx)),
  createUnit: async (req, res) => res.status(201).json(await s.createUnit(req.ctx, req.valid.body)),
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  pos: async (req, res) => res.json(await s.posCatalog(req.ctx)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  remove: async (req, res) => res.json(await s.remove(req.ctx, req.params.id)),
  availability: async (req, res) => res.json(await s.setAvailability(req.ctx, req.params.id, req.valid.body.isAvailable)),
  lookup: async (req, res) => res.json(await s.lookup(req.ctx, req.valid.query.code)),
  createVariant: async (req, res) => res.status(201).json(await s.createVariant(req.ctx, req.params.id, req.valid.body)),
  updateVariant: async (req, res) => res.json(await s.updateVariant(req.ctx, req.params.id, req.valid.body)),
  priceHistory: async (req, res) => res.json(await s.priceHistory(req.ctx, req.params.id)),
  sampleInfo: async (req, res) => res.json(await sample.info(req.ctx)),
  loadSample: async (req, res) => res.status(201).json(await sample.load(req.ctx)),
  modifierGroups: async (req, res) => res.json(await s.modifierGroups(req.ctx)),
  createModifierGroup: async (req, res) => res.status(201).json(await s.saveModifierGroup(req.ctx, null, req.valid.body)),
  updateModifierGroup: async (req, res) => res.json(await s.saveModifierGroup(req.ctx, req.params.id, req.valid.body)),
};
