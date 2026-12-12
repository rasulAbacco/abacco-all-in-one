import { Router } from 'express';
import { asyncHandler as h } from '../../../shared/middleware/asyncHandler.js';
import { authorize } from '../../../shared/middleware/authorize.js';
import { validate } from '../../../shared/middleware/validate.js';
import { idempotency } from '../../../shared/middleware/idempotency.js';
import { TRADE_PERMISSIONS as P } from './trade.permissions.js';
import { quotesController as qc, tradeController as tc } from './trade.controller.js';
import * as v from './trade.validation.js';

/** Contractor / trade accounts (hardware store). Viewing standing is for counter staff; changing terms is not. */
export const tradeAccountRoutes = Router();
tradeAccountRoutes.get('/', authorize(P.customers), validate({ query: v.tradeListQuery }), h(tc.list));
tradeAccountRoutes.post('/', authorize(P.trade), validate({ body: v.openTradeAccount }), h(tc.open));
tradeAccountRoutes.get('/:customerId', authorize(P.customers), h(tc.get));
tradeAccountRoutes.put('/:customerId', authorize(P.trade), validate({ body: v.tradeTerms }), h(tc.update));
tradeAccountRoutes.get('/:customerId/statement', authorize(P.customers), validate({ query: v.statementQuery }), h(tc.statement));

/** Quotes / estimates → bills and invoices. Converting makes a sale, so it needs the selling permissions too. */
export const quoteRoutes = Router();
quoteRoutes.get('/', authorize(P.quote), validate({ query: v.quoteListQuery }), h(qc.list));
quoteRoutes.post('/', authorize(P.quote), validate({ body: v.quoteBody }), h(qc.create));
quoteRoutes.get('/:id', authorize(P.quote), h(qc.get));
quoteRoutes.patch('/:id', authorize(P.quote), validate({ body: v.quoteUpdate }), h(qc.update));
quoteRoutes.post('/:id/status', authorize(P.quote), validate({ body: v.quoteStatusBody }), h(qc.setStatus));
quoteRoutes.post('/:id/convert', authorize(P.quote), authorize(P.create), authorize(P.pay), idempotency(), validate({ body: v.convertBody }), h(qc.convert));
