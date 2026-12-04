import Dexie from 'dexie';

/**
 * IndexedDB (Dexie) for offline selling. Holds the POS snapshot (catalog, taxes, payment methods, tables)
 * and the outbox of sales made offline. No passwords or tokens are stored here; on logout everything is cleared.
 * Health platforms never cache patient data offline.
 */
export const db = new Dexie('abacco');
db.version(1).stores({
  snapshot: 'businessId',               // { businessId, data, cursor, savedAt }
  outbox: 'clientId, businessId, status, createdAt', // queued mutations
});
// v2: last signed-in profile (user, businesses, entitlements; never tokens) so a till that reloads offline keeps selling.
db.version(2).stores({ session: 'key' });

export async function saveSnapshot(businessId, data) {
  await db.snapshot.put({ businessId, data, cursor: data.cursor, savedAt: new Date().toISOString() });
}
export const loadSnapshot = (businessId) => db.snapshot.get(businessId);
/**
 * Sign-out: drops the cached menu/catalog, the offline profile and every outbox entry that is already settled.
 * Sales still waiting to sync are kept, so money taken offline is never thrown away; they go out on the next sync.
 */
export async function clearOfflineData() {
  await db.snapshot.clear();
  await db.session.clear();
  await db.outbox.filter((m) => m.status !== 'pending').delete();
}

export async function saveOfflineSession({ user, businesses, ent }) {
  await db.session.put({ key: 'current', user, businesses, ent, savedAt: new Date().toISOString() });
}
export const loadOfflineSession = async () => (await db.session.get('current')) || null;
export const clearOfflineSession = () => db.session.clear();
