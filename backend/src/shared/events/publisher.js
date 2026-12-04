import { mainDb } from '../db/mainClient.js';
import { withSystem } from '../db/transaction.js';
import { logger } from '../logger/index.js';

const subscribers = new Set();
/** In-process subscribers (Socket.IO gateway, notification fan-out). */
export function onDomainEvent(fn) { subscribers.add(fn); return () => subscribers.delete(fn); }

/** Publishes unpublished outbox rows in order. Safe to run on several instances (SKIP LOCKED). */
export async function publishBatch(limit = 100) {
  return withSystem(async (tx) => {
    const rows = await tx.$queryRaw`
      SELECT id, account_id, business_id, type, payload, created_at FROM core.outbox_events
      WHERE published_at IS NULL ORDER BY created_at LIMIT ${limit} FOR UPDATE SKIP LOCKED`;
    for (const row of rows) {
      const event = { id: row.id, accountId: row.account_id, businessId: row.business_id, type: row.type, payload: row.payload, createdAt: row.created_at };
      for (const fn of subscribers) {
        try { await fn(event); } catch (err) { logger.warn({ err: err.message, type: event.type }, 'event subscriber failed'); }
      }
    }
    if (rows.length) {
      await tx.$executeRaw`UPDATE core.outbox_events SET published_at = now(), attempts = attempts + 1 WHERE id = ANY(${rows.map((r) => r.id)}::uuid[])`;
    }
    return rows.length;
  });
}

let timer = null;
export function startOutboxPublisher(intervalMs = 1000) {
  if (timer) return;
  const tick = async () => {
    try { await publishBatch(); } catch (err) { logger.warn({ err: err.message }, 'outbox publish failed'); }
    timer = setTimeout(tick, intervalMs);
  };
  timer = setTimeout(tick, intervalMs);
}
export function stopOutboxPublisher() { if (timer) clearTimeout(timer); timer = null; }
export { mainDb };
