import { env } from './shared/config/env.js';
import { logger } from './shared/logger/index.js';
import { mainDb } from './shared/db/mainClient.js';
import { healthDb } from './shared/db/healthClient.js';
import { startOutboxPublisher, stopOutboxPublisher, onDomainEvent } from './shared/events/publisher.js';
import { createRedisConnection } from './shared/cache/redis.js';

/**
 * Background worker (`npm run worker`). When OUTBOX_PUBLISHER=worker, it publishes outbox events to the Redis
 * channel `abacco:events`; API instances relay them to Socket.IO rooms (see sockets/index.js). Run API with
 * OUTBOX_PUBLISHER=off in that setup. With the default (inprocess) the API publishes itself and this worker idles.
 */
if (env.OUTBOX_PUBLISHER === 'worker') {
  const redis = createRedisConnection('worker-publisher');
  if (!redis) { logger.error('OUTBOX_PUBLISHER=worker needs REDIS_URL'); process.exit(1); }
  onDomainEvent((e) => redis.publish('abacco:events', JSON.stringify(e)));
  startOutboxPublisher(500);
  logger.info('worker publishing outbox events to Redis');
} else {
  logger.info({ mode: env.OUTBOX_PUBLISHER }, 'worker idle (API publishes events in-process)');
}

async function shutdown() {
  stopOutboxPublisher();
  await Promise.allSettled([mainDb.$disconnect(), healthDb.$disconnect()]);
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
