import { purchasingService as s } from './purchasing.service.js';

/** HTTP only: validated input in, service result out. */
export const purchasingController = {
  list: async (req, res) => res.json(await s.list(req.ctx, req.valid.query)),
  summary: async (req, res) => res.json(await s.summary(req.ctx)),
  reorderSuggestions: async (req, res) => res.json(await s.reorderSuggestions(req.ctx, req.valid.query)),
  createReorder: async (req, res) => res.status(201).json(await s.createReorder(req.ctx, req.valid.body)),
  get: async (req, res) => res.json(await s.get(req.ctx, req.params.id)),
  create: async (req, res) => res.status(201).json(await s.create(req.ctx, req.valid.body)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.params.id, req.valid.body)),
  status: async (req, res) => res.json(await s.setStatus(req.ctx, req.params.id, req.valid.body.status, req.valid.body.reason)),
  submit: async (req, res) => res.json(await s.submit(req.ctx, req.params.id)),
  approve: async (req, res) => res.json(await s.approve(req.ctx, req.params.id)),
  send: async (req, res) => res.json(await s.send(req.ctx, req.params.id)),
  cancel: async (req, res) => res.json(await s.cancel(req.ctx, req.params.id, req.valid.body)),
  close: async (req, res) => res.json(await s.close(req.ctx, req.params.id, req.valid.body)),
  receivePo: async (req, res) => res.status(201).json(await s.receivePo(req.ctx, req.params.id, req.valid.body)),
  receipts: async (req, res) => res.json(await s.receipts(req.ctx)),
  receive: async (req, res) => res.status(201).json(await s.receive(req.ctx, req.valid.body)),
};
