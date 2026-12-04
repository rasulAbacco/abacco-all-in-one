import { rolesService as s } from './roles.service.js';
import { overridesService as o } from './overrides.service.js';

export const rolesController = {
  list: async (req, res) => res.json(await s.list(req.ctx)),
  catalogue: async (req, res) => res.json(s.catalogue(req.ctx)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  remove: async (req, res) => res.json(await s.remove(req.ctx, req.params.id)),
  requestOverride: async (req, res) => res.status(201).json(await o.request(req.ctx, req.valid.body)),
  approveOverride: async (req, res) => res.json(await o.approve(req.ctx, req.params.id, req.valid.body)),
};
