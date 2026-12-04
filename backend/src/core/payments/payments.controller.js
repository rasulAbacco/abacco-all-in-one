import { paymentsService as s } from './payments.service.js';

export const paymentsController = {
  pay: async (req, res) => res.json(await s.pay(req.ctx, req.params.id, req.valid.body)),
  checkout: async (req, res) => { const out = await s.checkout(req.ctx, req.valid.body); res.status(out.replay ? 200 : 201).json(out); },
  adjustTip: async (req, res) => res.json(await s.adjustTip(req.ctx, req.params.id, req.valid.body)),
  voidPayment: async (req, res) => res.json(await s.voidPayment(req.ctx, req.params.id, req.valid.body)),
  methods: async (req, res) => res.json(await s.methods(req.ctx)),
  updateMethod: async (req, res) => res.json(await s.updateMethod(req.ctx, req.params.method, req.valid.body)),
  giftCard: async (req, res) => res.json(await s.giftCard(req.ctx, req.params.code)),
  giftCards: async (req, res) => res.json(await s.giftCards(req.ctx, req.valid.query)),
  issueGiftCard: async (req, res) => res.status(201).json(await s.issueGiftCard(req.ctx, req.valid.body)),
};
