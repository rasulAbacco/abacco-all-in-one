import { crmService as s } from './crm.service.js';

export const crmController = {
  addNote: async (req, res) => res.status(201).json(await s.addNote(req.ctx, req.params.customerId, req.valid.body)),
  updateNote: async (req, res) => res.json(await s.updateNote(req.ctx, req.params.id, req.valid.body)),
  feedback: async (req, res) => res.json(await s.feedback(req.ctx)),
  reminders: async (req, res) => res.json(await s.reminders(req.ctx)),
  dues: async (req, res) => res.json(await s.dues(req.ctx)),
  postLedger: async (req, res) => res.status(201).json(await s.postLedger(req.ctx, req.params.customerId, req.valid.body)),
};
