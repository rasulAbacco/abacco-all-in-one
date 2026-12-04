/**
 * Outbox pattern: domain events are written in the same transaction as the change,
 * then published (Socket.IO, notifications, summaries) by the publisher. No lost events.
 */
export function emitEvent(tx, ctx, type, payload = {}) {
  return tx.outboxEvent.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, type, payload } });
}

/** Change log for offline/Bridge pull sync (cursor = seq). */
export function logChange(tx, ctx, entity, recordId, op, payload, version = 1) {
  return tx.changeLog.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, entity, recordId: String(recordId), op, version, deviceId: ctx.deviceId || null, payload } });
}
