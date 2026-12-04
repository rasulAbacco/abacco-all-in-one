import { ordersService as s } from './orders.service.js';
import { refundsService as r } from './refunds.service.js';

const created = (res, out) => res.status(out.replay ? 200 : 201).json(out);
export const ordersController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
  create: async (req, res) => created(res, await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  addLines: async (req, res) => res.json(await s.addLines(req.ctx, req.params.id, req.valid.body)),
  updateLine: async (req, res) => res.json(await s.updateLine(req.ctx, req.params.id, req.params.lineId, req.valid.body)),
  compLine: async (req, res) => res.json(await s.compLine(req.ctx, req.params.id, req.params.lineId, req.valid.body)),
  uncompLine: async (req, res) => res.json(await s.uncompLine(req.ctx, req.params.id, req.params.lineId)),
  voidLine: async (req, res) => res.json(await s.voidLine(req.ctx, req.params.id, req.params.lineId, req.valid.body)),
  discount: async (req, res) => res.json(await s.discount(req.ctx, req.params.id, req.valid.body)),
  coupon: async (req, res) => res.json(await s.coupon(req.ctx, req.params.id, req.valid.body)),
  send: async (req, res) => res.json(await s.send(req.ctx, req.params.id, req.valid.body)),
  hold: async (req, res) => res.json(await s.hold(req.ctx, req.params.id, req.valid.body)),
  resume: async (req, res) => res.json(await s.resume(req.ctx, req.params.id)),
  void: async (req, res) => res.json(await s.void(req.ctx, req.params.id, req.valid.body)),
  split: async (req, res) => res.status(201).json(await s.split(req.ctx, req.params.id, req.valid.body)),
  merge: async (req, res) => res.json(await s.merge(req.ctx, req.params.id, req.valid.body)),
  refund: async (req, res) => res.status(201).json(await r.refund(req.ctx, req.params.id, req.valid.body)),
  exchange: async (req, res) => res.status(201).json(await r.exchange(req.ctx, req.params.id, req.valid.body)),
};
