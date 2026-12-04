import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { idempotency } from '../../shared/middleware/idempotency.js';
import { validate } from '../../shared/middleware/validate.js';
import * as c from './branches.controller.js';
import * as v from './branches.validation.js';

/** Multi-branch (module `multiBranch`). Permissions in the other store are checked by the service. */
export const branchesRoutes = Router();
branchesRoutes.get('/', authorize('reports.sales.view'), validate({ query: v.branchesQuery }), h(c.overview));
branchesRoutes.post('/copy-catalog', authorize('catalog.product.manage'), idempotency(), validate({ body: v.copyCatalogBody }), h(c.copyCatalog));
branchesRoutes.post('/transfers', authorize('inventory.stock.adjust'), idempotency(), validate({ body: v.transferBody }), h(c.transfer));
