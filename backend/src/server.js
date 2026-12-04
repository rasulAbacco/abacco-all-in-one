import http from 'node:http';
import { createApp } from './app.js';
import { env } from './shared/config/env.js';
import { logger } from './shared/logger/index.js';
import { mainDb } from './shared/db/mainClient.js';
import { healthDb } from './shared/db/healthClient.js';
import { attachSockets } from './sockets/index.js';
import { startOutboxPublisher, stopOutboxPublisher } from './shared/events/publisher.js';

const app = createApp();
const server = http.createServer(app);
const io = attachSockets(server);
if (env.OUTBOX_PUBLISHER === 'inprocess') startOutboxPublisher();

server.listen(env.PORT, () => logger.info({ port: env.PORT }, 'Abacco API listening'));

async function shutdown(signal) {
  logger.info({ signal }, 'shutting down');
  stopOutboxPublisher();
  io.close();
  server.close(async () => {
    await Promise.allSettled([mainDb.$disconnect(), healthDb.$disconnect()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
