import { toCsv } from '../../shared/utils/csv.js';
import { ForbiddenError } from '../../shared/errors/index.js';
import { can } from '../../shared/middleware/authorize.js';
import { reportsService as s } from './reports.service.js';
import { REPORT_PERMISSIONS as P } from './reports.permissions.js';
import { analyticsService } from './analytics.service.js';

/** JSON by default; ?format=csv streams a CSV of the report's main rows (needs reports.export). */
const send = (name, fn) => async (req, res) => {
  const out = await fn(req.ctx, req.valid.query);
  if (req.valid.query.format !== 'csv') return res.json({ data: out.data });
  if (!can(req.ctx, P.export)) throw new ForbiddenError('You cannot export reports.', 'EXPORT_DENIED');
  const rows = out.rows || (Array.isArray(out.data) ? out.data : out.data.topProducts || []);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-${req.valid.query.from || 'today'}.csv"`);
  return res.send(toCsv(rows, out.columns));
};

export const reportsController = {
  advanced: async (req, res) => res.json(await analyticsService.overview(req.ctx, req.valid.query)),
  sales: send('sales', s.sales), products: send('products', s.products), staff: send('staff', s.staff), tax: send('tax', s.tax),
  inventory: send('inventory', s.inventory), profitLoss: send('profit-loss', s.profitLoss),
};
