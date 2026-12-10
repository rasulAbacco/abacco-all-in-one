import { pickupService as s } from './pickup.service.js';

/** HTTP only: pickup screen (board, mark ready, call again, collected, back to preparing). */
export const pickupController = {
  board: async (req, res) => res.json(await s.board(req.ctx)),
  ready: async (req, res) => res.json(await s.markReady(req.ctx, req.valid.params.orderId)),
  call: async (req, res) => res.json(await s.callAgain(req.ctx, req.valid.params.orderId)),
  collected: async (req, res) => res.json(await s.collected(req.ctx, req.valid.params.orderId)),
  recall: async (req, res) => res.json(await s.recall(req.ctx, req.valid.params.orderId)),
};
