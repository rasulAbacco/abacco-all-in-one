import Dexie from 'dexie';

/**
 * IndexedDB (Dexie) for offline selling. Holds the POS snapshot (catalog, taxes, payment methods, tables)
 * and the outbox of sales made offline. No passwords or tokens are stored here; on logout everything is cleared.
 * Health platforms never cache patient data offline.
 */
// Own name: a plain 'abacco' database can already exist on the same origin (another app on the same localhost
// port), and opening it with a different layout fails with "Not yet support for changing primary key".
export const DB_NAME = 'abacco-pos';
const LEGACY_NAME = 'abacco';
export const db = new Dexie(DB_NAME);
db.version(1).stores({
  snapshot: 'businessId',               // { businessId, data, cursor, savedAt }
  outbox: 'clientId, businessId, status, createdAt', // queued mutations
});
// v2: last signed-in profile (user, businesses, entitlements; never tokens) so a till that reloads offline keeps selling.
db.version(2).stores({ session: 'key' });

/**
 * Move from the old 'abacco' database: sales still waiting to sync are moved over (copied here, then removed
 * there, so they are never sent twice or lost). Done before the database is used; anything else in the old
 * database is left alone (it may belong to another app), and a database we can't read is ignored.
 */
db.on('ready', async (vipDb) => {
  try {
    if (!(await Dexie.exists(LEGACY_NAME))) return;
    const old = new Dexie(LEGACY_NAME);
    await old.open(); // dynamic mode: opens whatever layout is there
    try {
      const t = old.tables.find((x) => x.name === 'outbox');
      if (t && t.schema.primKey.keyPath === 'clientId') {
        const pending = (await t.toArray()).filter((m) => m && m.clientId && m.status === 'pending');
        if (pending.length) {
          await vipDb.table('outbox').bulkPut(pending);
          await t.bulkDelete(pending.map((m) => m.clientId));
        }
      }
    } finally { old.close(); }
  } catch { /* not ours or unreadable: nothing to move */ }
});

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
