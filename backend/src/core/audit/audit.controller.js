import { auditService } from './audit.service.js';

export const auditController = {
  list: async (req, res) => res.json(await auditService.list(req.ctx, req.valid.query)),
};
