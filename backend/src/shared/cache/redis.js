import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from '../logger/index.js';

/** Optional Redis connection. The API degrades gracefully (in-memory cache, in-process outbox) without it. */
let client = null;
export function getRedis() {
  if (!env.REDIS_URL || env.isTest) return null;
  if (!client) {
    client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: false, enableOfflineQueue: false });
    client.on('error', (err) => logger.warn({ err: err.message }, 'redis unavailable'));
  }
  return client;
}

/**
 * Dedicated connection for pub/sub (Socket.IO adapter, event relay). Unlike the cache client it queues
 * commands until connected, because subscribe calls are issued at startup before the socket is open.
 */
export function createRedisConnection(name) {
  if (!env.REDIS_URL || env.isTest) return null;
  const c = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, connectionName: `abacco-${name}` });
  c.on('error', (err) => logger.warn({ err: err.message, connection: name }, 'redis unavailable'));
  return c;
}

/** Small in-process TTL cache for hot lookups (auth user, tenant access). */
export class TtlCache {
  constructor(ttlMs = 15000, max = 5000) { this.ttl = ttlMs; this.max = max; this.map = new Map(); }
  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.exp < Date.now()) { this.map.delete(key); return undefined; }
    return hit.value;
  }
  set(key, value) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, { value, exp: Date.now() + this.ttl });
  }
  delete(key) { this.map.delete(key); }
  deletePrefix(prefix) { for (const k of this.map.keys()) if (k.startsWith(prefix)) this.map.delete(k); }
  clear() { this.map.clear(); }
}
