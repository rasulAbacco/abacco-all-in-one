import { ZodError } from 'zod';
import { AppError } from './index.js';
import { logger } from '../logger/index.js';
import { recordError } from '../utils/errorSink.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: 'Endpoint not found.', requestId: req.id } });
}

 
export function errorHandler(err, req, res, _next) {
  let status = 500;
  let body = { code: 'INTERNAL', message: 'Something went wrong. Please try again.' };
  if (err instanceof AppError) {
    status = err.status;
    body = { code: err.code, message: err.message, details: err.details };
  } else if (err instanceof ZodError) {
    status = 422;
    body = { code: 'VALIDATION_FAILED', message: 'Some fields are not valid.', details: err.flatten().fieldErrors };
  } else if (err?.code === 'P2002') {
    status = 409;
    body = { code: 'DUPLICATE', message: 'A record with these details already exists.', details: { fields: err.meta?.target } };
  } else if (err?.code === 'P2025') {
    status = 404;
    body = { code: 'NOT_FOUND', message: 'Record not found.' };
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    body = { code: 'PAYLOAD_TOO_LARGE', message: 'Request is too large.' };
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    body = { code: 'BAD_JSON', message: 'Request body is not valid JSON.' };
  }
  if (status >= 500) {
    logger.error({ err, requestId: req.id, path: req.path }, 'unhandled error');
    recordError({ requestId: req.id, code: body.code, message: err?.message?.slice(0, 500) || 'error', path: req.path, status });
  }
  res.status(status).json({ error: { ...body, requestId: req.id } });
}
