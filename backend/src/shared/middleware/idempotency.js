import { createHash } from 'node:crypto';
import { withTenant } from '../db/transaction.js';
import { ConflictError, ValidationError } from '../errors/index.js';

const TTL_MS = 48 * 3600 * 1000;
const hashBody = (body) => createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex');

/**
 * Required on POSTs that create money or stock records. Replays the stored response of a successful request for a
 * repeated key; the same key with a different body is a 409. In-flight duplicates are a 409 too. Failed requests
 * (4xx / 5xx) do not keep the key, so a corrected retry goes through.
 */
export function idempotency({ required = true } = {}) {
  return async function idem(req, res, next) {
    const key = req.get('idempotency-key');
    if (!key) return required ? next(new ValidationError({ 'Idempotency-Key': ['Header is required for this request.'] }, 'Idempotency-Key header is required.')) : next();
    if (!/^[\w:.-]{8,128}$/.test(key)) return next(new ValidationError({ 'Idempotency-Key': ['Invalid format.'] }));
    const ctx = req.ctx;
    const requestHash = hashBody(req.body);
    try {
      const existing = await withTenant(ctx, async (tx) => {
        const found = await tx.idempotencyKey.findUnique({ where: { businessId_key: { businessId: ctx.businessId, key } } });
        if (found && found.expiresAt > new Date()) return found;
        if (found) await tx.idempotencyKey.delete({ where: { id: found.id } });
        await tx.idempotencyKey.create({ data: { businessId: ctx.businessId, key, method: req.method, path: req.originalUrl.slice(0, 200), requestHash, expiresAt: new Date(Date.now() + TTL_MS) } });
        return null;
      });
      if (existing) {
        if (existing.requestHash !== requestHash) throw new ConflictError('This Idempotency-Key was used with a different request.', 'IDEMPOTENCY_MISMATCH');
        if (existing.status == null) throw new ConflictError('The original request is still being processed.', 'IDEMPOTENCY_IN_PROGRESS');
        res.setHeader('Idempotent-Replay', 'true');
        return res.status(existing.status).json(existing.response);
      }
    } catch (err) {
      if (err?.code === 'P2002') return next(new ConflictError('The original request is still being processed.', 'IDEMPOTENCY_IN_PROGRESS'));
      return next(err);
    }
    const originalJson = res.json.bind(res);
    res.json = (payload) => {
      const status = res.statusCode;
      // Only a success is kept for replay. A rejected request (4xx: wrong amount, needs a manager, validation…)
      // created nothing, so its key is freed and the till can retry with corrected tenders under the same key.
      const store = status < 400
        ? withTenant(ctx, (tx) => tx.idempotencyKey.update({ where: { businessId_key: { businessId: ctx.businessId, key } }, data: { status, response: payload } }))
        : withTenant(ctx, (tx) => tx.idempotencyKey.delete({ where: { businessId_key: { businessId: ctx.businessId, key } } }));
      store.catch(() => {}).finally(() => originalJson(payload));
      return res;
    };
    next();
  };
}
