import { menuService as s } from './menu.service.js';

export const menuController = {
  availability: async (req, res) => res.json(await s.availability(req.ctx, req.valid.query)),
  menus: async (req, res) => res.json(await s.menus(req.ctx)),
  createMenu: async (req, res) => res.status(201).json(await s.createMenu(req.ctx, req.valid.body)),
  updateMenu: async (req, res) => res.json(await s.updateMenu(req.ctx, req.params.id, req.valid.body)),
  deleteMenu: async (req, res) => res.json(await s.deleteMenu(req.ctx, req.params.id)),
  limits: async (req, res) => res.json(await s.limits(req.ctx)),
  setLimit: async (req, res) => res.json(await s.setLimit(req.ctx, req.params.productId, req.valid.body)),
  clearLimit: async (req, res) => res.json(await s.clearLimit(req.ctx, req.params.productId)),
  set86: async (req, res) => res.json(await s.set86(req.ctx, req.params.productId, req.valid.body)),
};
