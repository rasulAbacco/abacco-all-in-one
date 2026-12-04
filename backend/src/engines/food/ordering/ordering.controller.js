import { orderingService as s } from './ordering.service.js';

export const orderingController = {
  activeOrders: async (req, res) => res.json(await s.activeOrders(req.ctx)),
  courses: async (req, res) => res.json(await s.courses(req.ctx, req.params.orderId)),
  fireCourse: async (req, res) => res.json(await s.fireCourse(req.ctx, req.params.orderId, req.valid.body)),
  repeatRound: async (req, res) => res.json(await s.repeatRound(req.ctx, req.params.orderId, req.valid.body)),
  moveItems: async (req, res) => res.json(await s.moveItems(req.ctx, req.params.orderId, req.valid.body)),
  splitBySeat: async (req, res) => res.status(201).json(await s.splitBySeat(req.ctx, req.params.orderId)),
  splitEqual: async (req, res) => res.json(await s.splitEqual(req.ctx, req.params.orderId, req.valid.query)),
  prebill: async (req, res) => res.json(await s.prebill(req.ctx, req.params.orderId, req.valid.body)),
};
