import { cashService as s } from './cash.service.js';

export const cashController = {
  registers: async (req, res) => res.json(await s.registers(req.ctx)),
  createRegister: async (req, res) => res.status(201).json(await s.createRegister(req.ctx, req.valid.body)),
  updateRegister: async (req, res) => res.json(await s.updateRegister(req.ctx, req.params.id, req.valid.body)),
  sessions: async (req, res) => res.json(await s.sessions(req.ctx, req.valid.query)),
  current: async (req, res) => res.json(await s.current(req.ctx, req.valid.query.registerId)),
  open: async (req, res) => res.status(201).json(await s.open(req.ctx, req.valid.body)),
  movement: async (req, res) => res.status(201).json(await s.movement(req.ctx, req.params.id, req.valid.body)),
  report: async (req, res) => res.json(await s.report(req.ctx, req.params.id)),
  close: async (req, res) => res.json(await s.close(req.ctx, req.params.id, req.valid.body)),
};
