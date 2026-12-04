import { tablesService as s } from './tables.service.js';

export const tablesController = {
  floor: async (req, res) => res.json(await s.floor(req.ctx)),
  createArea: async (req, res) => res.status(201).json(await s.createArea(req.ctx, req.valid.body)),
  updateArea: async (req, res) => res.json(await s.updateArea(req.ctx, req.params.id, req.valid.body)),
  createTable: async (req, res) => res.status(201).json(await s.createTable(req.ctx, req.valid.body)),
  updateTable: async (req, res) => res.json(await s.updateTable(req.ctx, req.params.id, req.valid.body)),
  saveLayout: async (req, res) => res.json(await s.saveLayout(req.ctx, req.valid.body)),
  setStatus: async (req, res) => res.json(await s.setStatus(req.ctx, req.params.id, req.valid.body)),
  open: async (req, res) => res.status(201).json(await s.open(req.ctx, req.params.id, req.valid.body)),
  assignServer: async (req, res) => res.json(await s.assignServer(req.ctx, req.params.id, req.valid.body)),
  transfer: async (req, res) => res.json(await s.transfer(req.ctx, req.params.id, req.valid.body)),
  merge: async (req, res) => res.json(await s.merge(req.ctx, req.params.id, req.valid.body)),
};
