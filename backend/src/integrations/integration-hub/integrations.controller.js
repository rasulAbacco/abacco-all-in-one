import { integrationsService as s } from './integrations.service.js';

export const integrationsController = {
  status: async (req, res) => res.json(await s.status(req.ctx)),
  accountingExport: async (req, res) => {
    const r = await s.accountingExport(req.ctx, req.valid.query);
    if (req.valid.query.format === 'json') return res.json({ data: r.rows, columns: r.columns });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="sales-journal-${r.from}-to-${r.to}.csv"`);
    return res.send(r.csv);
  },
};
