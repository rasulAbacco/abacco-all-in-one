import { describe, expect, it, vi, beforeEach } from 'vitest';
import { db, clearOfflineData, loadOfflineSession, saveOfflineSession } from './db.js';
import { queueSale, flushOutbox, pendingCount } from './outbox.js';
import * as client from '../shared/api/client.js';

describe('offline outbox', () => {
  beforeEach(async () => { await db.outbox.clear(); Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }); });

  it('queues sales and keeps them when the network fails', async () => {
    await queueSale('b1', { lines: [{ productId: 'p', quantity: 1 }] });
    expect(await pendingCount('b1')).toBe(1);
    const spy = vi.spyOn(client.api, 'post').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(flushOutbox('b1')).rejects.toThrow();
    expect(await pendingCount('b1')).toBe(1);
    spy.mockRestore();
  });

  it('marks applied and rejected results from the server, sending each clientId once', async () => {
    const a = await queueSale('b2', { lines: [] });
    const b = await queueSale('b2', { lines: [] });
    const spy = vi.spyOn(client.api, 'post').mockImplementation(async (_p, body) => ({ data: { results: body.mutations.map((m) => (m.clientId === a.clientId ? { clientId: m.clientId, status: 'applied' } : { clientId: m.clientId, status: 'rejected', error: { code: 'VALIDATION_FAILED' } })) } }));
    await flushOutbox('b2');
    expect(spy).toHaveBeenCalledTimes(1);
    expect((await db.outbox.get(a.clientId)).status).toBe('applied');
    expect((await db.outbox.get(b.clientId)).status).toBe('rejected');
    await flushOutbox('b2');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('sign-out keeps sales that have not synced yet, and drops the offline profile and settled entries', async () => {
    const pending = await queueSale('b3', { lines: [] });
    const done = await queueSale('b3', { lines: [] });
    await db.outbox.update(done.clientId, { status: 'applied' });
    await saveOfflineSession({ user: { id: 'u1' }, businesses: [], ent: { businessId: 'b3' } });
    expect((await loadOfflineSession()).ent.businessId).toBe('b3');
    await clearOfflineData();
    expect(await db.outbox.get(pending.clientId)).toBeTruthy();
    expect(await db.outbox.get(done.clientId)).toBeUndefined();
    expect(await loadOfflineSession()).toBeNull();
  });
});
