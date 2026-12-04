import { randomUUID } from 'node:crypto';

/** Accepts a sane inbound X-Request-Id or generates one; echoes it on the response. */
export function requestId(req, res, next) {
  const inbound = req.get('x-request-id');
  req.id = inbound && /^[\w.-]{8,64}$/.test(inbound) ? inbound : `req_${randomUUID()}`;
  res.setHeader('X-Request-Id', req.id);
  next();
}
