import { counterService as s } from './counter.service.js';

/** HTTP only: counter service (call numbers, pickup board, the usual, stamp card, café report). */
export const counterController = {
  board: async (req, res) => res.json(await s.board(req.ctx)),
  collected: async (req, res) => res.json(await s.collected(req.ctx, req.valid.params.orderId)),
  usual: async (req, res) => res.json(await s.usual(req.ctx, req.valid.params.customerId)),
  stamps: async (req, res) => res.json(await s.stamps(req.ctx, req.valid.params.customerId)),
  report: async (req, res) => res.json(await s.report(req.ctx, req.valid.query)),
};
