import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { env } from './shared/config/env.js';
import { logger } from './shared/logger/index.js';
import { requestId } from './shared/middleware/requestId.js';
import { apiLimiter } from './shared/middleware/rateLimiter.js';
import { errorHandler, notFoundHandler } from './shared/errors/errorHandler.js';
import { mainDb } from './shared/db/mainClient.js';
import { healthDb } from './shared/db/healthClient.js';
import { buildApiV1 } from './api/v1/index.js';
import { buildPlatformApi } from './platform/index.js';
import { buildSyncApi } from './sync/sync.routes.js';
import { buildWebhooks } from './webhooks/index.js';
import { usageMetrics } from './platform/monitoring/usageMetrics.js';
import { maintenanceMode } from './platform/system/maintenance.middleware.js';

/** Builds the Express app (no listen) — used by server.js and Supertest. */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestId);
  app.use(pinoHttp({
    logger, genReqId: (req) => req.id, autoLogging: !env.isTest,
    customProps: (req) => ({ businessId: req.ctx?.businessId }),
    serializers: { req: (req) => ({ id: req.id, method: req.method, url: req.url?.split('?')[0] }), res: (res) => ({ statusCode: res.statusCode }) },
  }));
  app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-site' },
  }));
  app.use(cors({ origin: env.corsOrigins, credentials: true, allowedHeaders: ['Content-Type', 'Authorization', 'X-Business-Id', 'Idempotency-Key', 'X-Device-Id', 'X-Override-Token', 'X-Request-Id', 'X-Requested-With'], exposedHeaders: ['X-Request-Id', 'Idempotent-Replay'] }));

  // Webhooks need the raw body for signature checks — mounted before JSON parsing.
  app.use('/webhooks', buildWebhooks());

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(usageMetrics);

  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', async (_req, res) => {
    const checks = {};
    try { await mainDb.$queryRaw`SELECT 1`; checks.mainDb = 'ok'; } catch { checks.mainDb = 'down'; }
    if (env.HEALTH_ENABLED) { try { await healthDb.$queryRaw`SELECT 1`; checks.healthDb = 'ok'; } catch { checks.healthDb = 'down'; } }
    const ok = Object.values(checks).every((v) => v === 'ok');
    res.status(ok ? 200 : 503).json({ status: ok ? 'ready' : 'degraded', checks });
  });

  app.use('/platform/api/v1', apiLimiter, buildPlatformApi());
  app.use('/api/v1', apiLimiter, maintenanceMode, buildApiV1());
  app.use('/sync/v1', apiLimiter, buildSyncApi());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
