import { promotionsService as s } from './promotions.service.js';

export const promotionsController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  current: async (req, res) => res.json(await s.current(req.ctx)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  coupons: async (req, res) => res.json(await s.coupons(req.ctx)),
  createCoupon: async (req, res) => res.status(201).json(await s.createCoupon(req.ctx, req.valid.body)),
  updateCoupon: async (req, res) => res.json(await s.updateCoupon(req.ctx, req.params.id, req.valid.body)),
  checkCoupon: async (req, res) => res.json(await s.checkCoupon(req.ctx, req.valid.query)),
};
