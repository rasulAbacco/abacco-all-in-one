import { foodSettingsService as s } from './settings.service.js';

export const foodSettingsController = {
  get: async (req, res) => res.json(await s.get(req.ctx)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.valid.body)),
};
