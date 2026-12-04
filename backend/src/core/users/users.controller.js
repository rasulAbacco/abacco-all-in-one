import { usersService as s } from './users.service.js';

export const usersController = {
  list: async (req, res) => res.json(await s.list(req.ctx)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  setStatus: async (req, res) => res.json(await s.setStatus(req.ctx, req.params.id, req.valid.body)),
  resetPassword: async (req, res) => res.json(await s.resetPassword(req.ctx, req.params.id, req.valid.body)),
  unlock: async (req, res) => res.json(await s.unlock(req.ctx, req.params.id)),
  signOut: async (req, res) => res.json(await s.signOutEverywhere(req.ctx, req.params.id)),
  grantAccess: async (req, res) => res.json(await s.grantAccess(req.ctx, req.params.id, req.valid.body)),
};
