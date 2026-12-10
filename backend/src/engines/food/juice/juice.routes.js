import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { moduleGuard } from '../../../shared/middleware/moduleGuard.js';
import { validate } from '../../../shared/middleware/validate.js';
import { idempotency } from '../../../shared/middleware/idempotency.js';
import { FOOD_PERMISSIONS as P } from '../food.permissions.js';
import { requireCombos, requireJuice } from './juice.service.js';
import { juiceController as c } from './juice.controller.js';
import * as v from './juice.validation.js';

/** Fresh produce (Juice center config juiceService.produce): fruit stock by weight, use-by batches, waste, report. */
export const produceRoutes = Router();
produceRoutes.use(requireJuice('produce'));
produceRoutes.get('/', authorize('inventory.stock.view', P.produce), h(c.produce));
produceRoutes.post('/', authorize('catalog.product.manage'), validate({ body: v.produceBody }), h(c.createProduce));
produceRoutes.put('/:id', authorize('catalog.product.manage'), validate({ params: v.idParam, body: v.setProduceBody }), h(c.setProduce));
produceRoutes.post('/receive', authorize(P.produce, 'inventory.stock.adjust', 'purchasing.receipt.create'), idempotency(), validate({ body: v.receiveBody }), h(c.receive));
produceRoutes.post('/waste', authorize(P.waste), idempotency(), validate({ body: v.wasteBody }), h(c.waste));
produceRoutes.post('/write-off-expired', authorize(P.produce, 'inventory.stock.adjust'), idempotency(), validate({ body: v.writeOffBody }), h(c.writeOffExpired));
produceRoutes.get('/report', moduleGuard('reports'), authorize(P.reports, 'reports.inventory.view', 'reports.sales.view'), validate({ query: v.range }), h(c.report));

/** Combo / meal deals (config comboDeals: Juice center, Fast food): deal price + choice slots, sold through the counter till. */
export const combosRoutes = Router();
combosRoutes.use(requireCombos());
combosRoutes.get('/', authorize(P.combo, 'catalog.product.view'), h(c.combos));
combosRoutes.post('/', authorize(P.combo), validate({ body: v.comboBody }), h(c.createCombo));
combosRoutes.put('/:id', authorize(P.combo), validate({ params: v.idParam, body: v.comboUpdateBody }), h(c.updateCombo));
