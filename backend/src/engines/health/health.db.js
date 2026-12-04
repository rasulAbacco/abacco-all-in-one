import { healthDb } from '../../shared/db/healthClient.js';
import { withTenant } from '../../shared/db/transaction.js';
import { ForbiddenError, NotFoundError } from '../../shared/errors/index.js';
import { can } from '../../shared/middleware/authorize.js';

/**
 * PHI lives only in the Health DB. Every health request runs in a Health DB transaction with the tenant set
 * for RLS (same policy as the Main DB). Nothing returned from here may be written to Main DB tables
 * (audit, outbox, idempotency, notifications) except opaque ids and amounts.
 */
export const withHealth = (ctx, fn) => withTenant(ctx, fn, { client: healthDb });

/** Append-only PHI access log (who, which patient, which section, why). Written in the same transaction as the access. */
export function logPhi(tx, ctx, { patientId = null, action, section, reason = null, breakGlass = false }) {
  return tx.phiAccessLog.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, userId: ctx.userId, patientId, action, section, reason, breakGlass, ip: ctx.ip || null, requestId: ctx.requestId || null } });
}

/**
 * Clinical sections need health.record.view. Users holding only health.breakglass may open them in an
 * emergency by sending a reason (X-Break-Glass-Reason); the access is logged with breakGlass=true.
 */
export function clinicalAccess(ctx, write = false) {
  if (can(ctx, write ? 'health.record.write' : 'health.record.view')) return { breakGlass: false, reason: null };
  if (!write && can(ctx, 'health.breakglass') && ctx.breakGlassReason) return { breakGlass: true, reason: ctx.breakGlassReason };
  throw new ForbiddenError('You do not have access to clinical records.', 'PERMISSION_DENIED');
}

export async function nextHealthNumber(tx, businessId, type, prefix, padding = 6) {
  const rows = await tx.$queryRaw`
    INSERT INTO health.number_sequences (business_id, type, prefix, next_value, padding)
    VALUES (${businessId}::uuid, ${type}, ${prefix}, 2, ${padding})
    ON CONFLICT (business_id, type) DO UPDATE SET next_value = health.number_sequences.next_value + 1
    RETURNING prefix, next_value - 1 AS value, padding`;
  const r = rows[0];
  return `${r.prefix}-${String(Number(r.value)).padStart(Number(r.padding), '0')}`;
}

export async function getPatient(tx, ctx, id) {
  const p = await tx.patient.findFirst({ where: { id, businessId: ctx.businessId } });
  if (!p) throw new NotFoundError('Patient');
  return p;
}
