import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Small JSON store. `protect`/`unprotect` encrypt values at rest (Electron passes safeStorage, which uses
 * the OS keychain / DPAPI). The CLI (development) falls back to a 0600 file and says so.
 */
export function createStore(file, { protect = null, unprotect = null } = {}) {
  let cache = {};
  if (existsSync(file)) {
    try {
      const raw = readFileSync(file);
      cache = JSON.parse(unprotect ? unprotect(raw) : raw.toString('utf8'));
    } catch { cache = {}; }
  }
  return {
    get: (k) => cache[k],
    async set(k, v) {
      cache = { ...cache, [k]: v };
      mkdirSync(dirname(file), { recursive: true });
      const json = JSON.stringify(cache);
      writeFileSync(file, protect ? protect(json) : json, { mode: 0o600 });
    },
    encrypted: !!protect,
  };
}
