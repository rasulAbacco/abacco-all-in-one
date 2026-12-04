import express, { Router } from 'express';
import { z } from 'zod';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { validate } from '../../shared/middleware/validate.js';
import { filesService as s, ALLOWED_TYPES, MAX_BYTES } from './files.service.js';

export const filesRoutes = Router();
filesRoutes.get('/', validate({ query: z.object({ entity: z.string().max(40).optional(), entityId: z.string().max(64).optional() }) }), h(async (req, res) => res.json(await s.list(req.ctx, req.valid.query))));
filesRoutes.post('/', express.raw({ type: Object.keys(ALLOWED_TYPES), limit: MAX_BYTES }), validate({ query: z.object({ fileName: z.string().max(120).optional(), entity: z.string().max(40).optional(), entityId: z.string().max(64).optional() }) }), h(async (req, res) => {
  res.status(201).json(await s.upload(req.ctx, { buffer: Buffer.isBuffer(req.body) ? req.body : null, mimeType: req.get('content-type')?.split(';')[0], ...req.valid.query }));
}));
filesRoutes.get('/:id', h(async (req, res) => {
  const { file, buffer } = await s.get(req.ctx, req.params.id);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${file.mimeType.startsWith('image/') ? 'inline' : 'attachment'}; filename="${file.fileName}"`);
  res.send(buffer);
}));
filesRoutes.delete('/:id', h(async (req, res) => res.json(await s.remove(req.ctx, req.params.id))));

/** Public pictures (items and categories) for the till, shelf screens and receipts: images only, no tenant data. */
export const mediaRoutes = Router();
mediaRoutes.get('/:id', h(async (req, res) => {
  const { file, buffer } = await s.media(req.params.id);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.send(buffer);
}));
