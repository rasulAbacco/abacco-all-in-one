import { quotesService as quotes } from './quotes.service.js';
import { tradeAccountsService as accounts } from './tradeAccounts.service.js';

/** HTTP only: request → service → JSON. */
const j = (fn, status = 200) => async (req, res) => res.status(status).json(await fn(req));
export const tradeController = {
  list: j((req) => accounts.list(req.ctx, req.valid.query)),
  get: j((req) => accounts.get(req.ctx, req.params.customerId)),
  open: j((req) => accounts.open(req.ctx, req.valid.body), 201),
  update: j((req) => accounts.update(req.ctx, req.params.customerId, req.valid.body)),
  statement: j((req) => accounts.statement(req.ctx, req.params.customerId, req.valid.query)),
};
export const quotesController = {
  list: j((req) => quotes.list(req.ctx, req.valid.query)),
  get: j((req) => quotes.get(req.ctx, req.params.id)),
  create: j((req) => quotes.create(req.ctx, req.valid.body), 201),
  update: j((req) => quotes.update(req.ctx, req.params.id, req.valid.body)),
  setStatus: j((req) => quotes.setStatus(req.ctx, req.params.id, req.valid.body)),
  convert: j((req) => quotes.convert(req.ctx, req.params.id, req.valid.body), 201),
};
