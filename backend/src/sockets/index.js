import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { env } from '../shared/config/env.js';
import { logger } from '../shared/logger/index.js';
import { createRedisConnection } from '../shared/cache/redis.js';
import { onDomainEvent } from '../shared/events/publisher.js';
import { createAuthenticate } from '../shared/middleware/authenticate.js';
import { createTenant } from '../shared/middleware/tenant.js';
import { loadAuthUser } from '../core/auth/auth.service.js';
import { loadTenantContext } from '../core/businesses/tenantContext.service.js';
import { platformAuthenticate, requireMfaComplete } from '../platform/shared/platformAuth.middleware.js';

/** Runs an Express-style middleware against the socket handshake (same checks as the REST API). */
function runMiddleware(mw, req) {
  return new Promise((resolve, reject) => { mw(req, {}, (err) => (err ? reject(err) : resolve())); });
}
function handshakeRequest(socket) {
  const { token, businessId, deviceId } = socket.handshake.auth || {};
  const headers = { authorization: token ? `Bearer ${token}` : '', 'x-business-id': businessId || '', 'x-device-id': deviceId || '' };
  return { get: (name) => headers[name.toLowerCase()] || undefined, id: socket.id, ip: socket.handshake.address };
}

const authenticate = createAuthenticate({ loadUser: loadAuthUser });
const tenant = createTenant({ loadContext: loadTenantContext });

/**
 * Realtime gateway. Customer sockets join `biz:<businessId>` (KDS, table board, order and stock updates)
 * after the same token + tenant checks as REST; platform admins use the /platform namespace with platform
 * tokens only. Events come from the transactional outbox, so a socket message always matches committed data.
 * With REDIS_URL set, the Redis adapter fans events out across API instances.
 */
export function attachSockets(server) {
  const io = new Server(server, { cors: { origin: env.corsOrigins, credentials: true }, serveClient: false, pingInterval: 20000 });
  const pub = createRedisConnection('socket-pub');
  const redis = pub;
  if (pub) io.adapter(createAdapter(pub, createRedisConnection('socket-sub')));

  io.use(async (socket, next) => {
    try {
      const req = handshakeRequest(socket);
      await runMiddleware(authenticate, req);
      await runMiddleware(tenant, req);
      socket.data.ctx = { userId: req.ctx.userId, businessId: req.ctx.businessId, accountId: req.ctx.accountId, engine: req.ctx.engine };
      next();
    } catch (err) {
      next(Object.assign(new Error(err.code || 'UNAUTHORIZED'), { data: { code: err.code || 'UNAUTHORIZED' } }));
    }
  });
  io.on('connection', (socket) => {
    const { businessId, userId } = socket.data.ctx;
    socket.join([`biz:${businessId}`, `user:${userId}`]);
    socket.emit('ready', { businessId });
  });

  const platform = io.of('/platform');
  platform.use(async (socket, next) => {
    try {
      const req = handshakeRequest(socket);
      await runMiddleware(platformAuthenticate, req);
      await runMiddleware(requireMfaComplete, req);
      socket.data.adminId = req.admin.id;
      next();
    } catch (err) { next(Object.assign(new Error(err.code || 'UNAUTHORIZED'), { data: { code: err.code || 'UNAUTHORIZED' } })); }
  });
  platform.on('connection', (socket) => { socket.join('platform'); socket.emit('ready', {}); });

  // Worker mode: every instance receives every event from Redis pub/sub, so emit locally only (no adapter fan-out).
  const workerMode = env.OUTBOX_PUBLISHER === 'worker' && !!redis;
  const deliver = (e) => {
    const message = { id: e.id, type: e.type, payload: e.payload, at: e.createdAt };
    if (e.businessId) (workerMode ? io.local : io).to(`biz:${e.businessId}`).emit('event', message);
    if (!e.businessId || e.type.startsWith('platform.')) (workerMode ? platform.local : platform).to('platform').emit('event', message);
  };
  if (workerMode) {
    // Events published by the worker process; each API instance relays them to its own sockets.
    const sub = createRedisConnection('event-relay');
    sub.subscribe('abacco:events');
    sub.on('message', (_ch, raw) => { try { deliver(JSON.parse(raw)); } catch { /* malformed message ignored */ } });
  } else {
    onDomainEvent(deliver);
  }
  logger.info({ redisAdapter: !!redis }, 'socket gateway ready');
  return io;
}
