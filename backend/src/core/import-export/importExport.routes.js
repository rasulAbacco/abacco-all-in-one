import express, { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { importExportService as s, PRODUCT_COLUMNS } from './importExport.service.js';
import { toCsv } from '../../shared/utils/csv.js';

const csv = (res, name, body) => { res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`); res.send(body); };
export const importExportRoutes = Router();
importExportRoutes.get('/templates/products', h(async (_req, res) => csv(res, 'products-template', toCsv([{ name: 'Milk 1L', sku: 'MILK1', barcode: '4006381333931', category: 'Dairy', price: '1.99', cost: '1.20', unit: 'each', soldByWeight: 'false', stock: '24', lowStockThreshold: '5', kind: 'GOODS' }], PRODUCT_COLUMNS))));
importExportRoutes.post('/products', authorize('catalog.product.manage'), express.text({ type: ['text/csv', 'text/plain'], limit: '5mb' }), validate({ query: z.object({ dryRun: z.enum(['true', 'false']).default('false') }) }), h(async (req, res) => res.json(await s.importProducts(req.ctx, typeof req.body === 'string' ? req.body : '', { dryRun: req.valid.query.dryRun === 'true' }))));
importExportRoutes.get('/products.csv', authorize('reports.export', 'catalog.product.manage'), h(async (req, res) => csv(res, 'products', await s.exportProducts(req.ctx))));
importExportRoutes.get('/customers.csv', authorize('reports.export'), h(async (req, res) => csv(res, 'customers', await s.exportCustomers(req.ctx))));
