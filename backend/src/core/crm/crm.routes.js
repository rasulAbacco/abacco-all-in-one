import { Router } from 'express';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { idempotency } from '../../shared/middleware/idempotency.js';
import { crmController as c } from './crm.controller.js';
import { CRM_PERMISSIONS as P } from './crm.permissions.js';
import * as v from './crm.validation.js';

export const crmRoutes = Router();
crmRoutes.post('/customers/:customerId/notes', authorize(P.notes, 'customers.customer.manage'), validate({ body: v.noteBody }), h(c.addNote));
crmRoutes.patch('/notes/:id', authorize(P.notes), validate({ body: v.noteUpdate }), h(c.updateNote));
crmRoutes.get('/feedback', authorize(P.view), h(c.feedback));
crmRoutes.get('/reminders', authorize(P.view), h(c.reminders));
crmRoutes.get('/dues', authorize(P.view), h(c.dues));
crmRoutes.post('/customers/:customerId/ledger', authorize(P.ledger, 'payments.payment.take'), idempotency(), validate({ body: v.ledgerBody }), h(c.postLedger));
