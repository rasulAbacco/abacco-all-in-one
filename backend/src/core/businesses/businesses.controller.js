import { businessesService as s } from './businesses.service.js';
import { authService } from '../auth/auth.service.js';

export const businessesController = {
  mine: async (req, res) => res.json({ data: (await authService.me(req.auth.userId)).businesses }),
  catalog: async (req, res) => res.json(await s.catalog(req.auth)),
  create: async (req, res) => {
    const { data, replayed } = await s.create(req.auth, req.valid.body, req.get('idempotency-key'));
    if (replayed) res.setHeader('Idempotent-Replay', 'true');
    res.status(201).json({ data });
  },
  current: async (req, res) => res.json(await s.current(req.ctx)),
  update: async (req, res) => res.json(await s.update(req.ctx, req.valid.body)),
  updateSettings: async (req, res) => res.json(await s.updateSettings(req.ctx, req.valid.body)),
  modules: async (req, res) => res.json(await s.modules(req.ctx)),
  toggleModule: async (req, res) => res.json(await s.toggleModule(req.ctx, req.params.key, req.valid.body.enabled)),
  entitlements: async (req, res) => res.json(s.entitlements(req.ctx)),
};
