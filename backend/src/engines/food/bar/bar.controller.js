import { barService } from './bar.service.js';
import { happyHoursService } from './happyHours.service.js';
import { barStockService } from './barStock.service.js';

/** HTTP only: unwraps validated input and calls the services (business rules live there). */
const send = (status = 200) => (fn) => async (req, res) => res.status(status).json(await fn(req));
const ok = send(200); const created = send(201);

export const barController = {
  tabs: ok((req) => barService.tabs(req.ctx)),
  openTab: created((req) => barService.openTab(req.ctx, req.valid.body)),
  updateTab: ok((req) => barService.updateTab(req.ctx, req.valid.params.id, req.valid.body)),
  anotherRound: ok((req) => barService.anotherRound(req.ctx, req.valid.params.id)),

  happyHours: ok((req) => happyHoursService.list(req.ctx)),
  happyNow: ok((req) => happyHoursService.now(req.ctx)),
  createHappyHour: created((req) => happyHoursService.create(req.ctx, req.valid.body)),
  updateHappyHour: ok((req) => happyHoursService.update(req.ctx, req.valid.params.id, req.valid.body)),
  removeHappyHour: ok((req) => happyHoursService.remove(req.ctx, req.valid.params.id)),
  happyReport: ok((req) => happyHoursService.report(req.ctx, req.valid.query)),

  stock: ok((req) => barStockService.overview(req.ctx)),
  createContainer: created((req) => barStockService.createContainer(req.ctx, req.valid.body)),
  setContainer: ok((req) => barStockService.setContainer(req.ctx, req.valid.params.id, req.valid.body)),
  createPours: created((req) => barStockService.createPours(req.ctx, req.valid.body)),
  receive: created((req) => barStockService.receive(req.ctx, req.valid.body)),
  kegs: ok((req) => barStockService.kegs(req.ctx)),
  tapKeg: created((req) => barStockService.tapKeg(req.ctx, req.valid.body)),
  emptyKeg: ok((req) => barStockService.emptyKeg(req.ctx, req.valid.params.id, req.valid.body)),
  counts: ok((req) => barStockService.counts(req.ctx)),
  postCount: created((req) => barStockService.postCount(req.ctx, req.valid.body)),
  stockReport: ok((req) => barStockService.report(req.ctx, req.valid.query)),
};
