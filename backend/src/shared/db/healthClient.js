import { PrismaClient } from '../../../generated/health/index.js';
import { env } from '../config/env.js';
import { plainResultsExtension } from './serialize.js';

const globalForPrisma = globalThis;

function create() {
  const base = new PrismaClient({
    datasourceUrl: env.HEALTH_DATABASE_URL,
    log: env.isProd ? ['error'] : ['error', 'warn'],
    transactionOptions: { maxWait: 5000, timeout: 20000 },
  });
  return base.$extends(plainResultsExtension);
}

/** Health DB client (PHI). Only engines/health may import this. */
export const healthDb = globalForPrisma.__abaccoHealthDb ?? create();
if (!env.isProd) globalForPrisma.__abaccoHealthDb = healthDb;
