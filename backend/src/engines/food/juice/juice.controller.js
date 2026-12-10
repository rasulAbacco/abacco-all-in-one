import { juiceService } from './juice.service.js';
import { combosService } from './combos.service.js';

/** HTTP only: unwraps validated input and calls the services (business rules live there). */
const send = (status = 200) => (fn) => async (req, res) => res.status(status).json(await fn(req));
const ok = send(200); const created = send(201);

export const juiceController = {
  produce: ok((req) => juiceService.overview(req.ctx)),
  createProduce: created((req) => juiceService.createProduce(req.ctx, req.valid.body)),
  setProduce: ok((req) => juiceService.setProduce(req.ctx, req.valid.params.id, req.valid.body)),
  receive: created((req) => juiceService.receive(req.ctx, req.valid.body)),
  waste: created((req) => juiceService.logWaste(req.ctx, req.valid.body)),
  writeOffExpired: ok((req) => juiceService.writeOffExpired(req.ctx, req.valid.body)),
  report: ok((req) => juiceService.report(req.ctx, req.valid.query)),

  combos: ok((req) => combosService.list(req.ctx)),
  createCombo: created((req) => combosService.create(req.ctx, req.valid.body)),
  updateCombo: ok((req) => combosService.update(req.ctx, req.valid.params.id, req.valid.body)),
};
