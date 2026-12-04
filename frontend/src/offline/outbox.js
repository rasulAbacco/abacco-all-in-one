import { db } from './db.js';
import { api, newKey } from '../shared/api/client.js';

const subscribers = new Set();
export const onOutboxChange = (fn) => { subscribers.add(fn); return () => subscribers.delete(fn); };
const notify = async (businessId) => { const n = await pendingCount(businessId); subscribers.forEach((fn) => fn(n)); };

export const pendingCount = (businessId) => db.outbox.where({ businessId }).filter((m) => m.status !== 'applied').count();
export const listOutbox = (businessId) => db.outbox.where({ businessId }).reverse().sortBy('createdAt');

/** Queues a sale made offline. clientId is the idempotency key end to end (server never applies it twice). */
export async function queueSale(businessId, payload) {
  const m = { clientId: newKey(), businessId, type: 'sale', createdAt: new Date().toISOString(), payload, status: 'pending', attempts: 0, error: null };
  await db.outbox.add(m);
  await notify(businessId);
  return m;
}

let flushing = false;
/** Sends pending mutations in batches. Network errors keep them pending; business errors mark them rejected for review. */
export async function flushOutbox(businessId) {
  if (flushing || !navigator.onLine) return { sent: 0 };
  flushing = true;
  try {
    const pending = (await db.outbox.where({ businessId }).toArray()).filter((m) => m.status === 'pending').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    let sent = 0;
    for (let i = 0; i < pending.length; i += 50) {
      const batch = pending.slice(i, i + 50);
      const res = await api.post('/push', { mutations: batch.map(({ clientId, type, createdAt, payload }) => ({ clientId, type, createdAt, payload })) }, { base: '/sync/v1' });
      for (const r of res.data.results) {
        const status = r.status === 'rejected' ? 'rejected' : 'applied';
        await db.outbox.update(r.clientId, { status, result: r, error: r.error || null, attempts: (batch.find((b) => b.clientId === r.clientId)?.attempts || 0) + 1 });
        sent += 1;
      }
    }
    return { sent };
  } finally {
    flushing = false;
    await notify(businessId);
  }
}

export async function retryRejected(businessId, clientId) { await db.outbox.update(clientId, { status: 'pending', error: null }); await notify(businessId); }
export async function discard(businessId, clientId) { await db.outbox.delete(clientId); await notify(businessId); }
