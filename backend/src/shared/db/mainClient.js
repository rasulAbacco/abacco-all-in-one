import { PrismaClient } from '../../../generated/main/index.js';
import { env } from '../config/env.js';
import { plainResultsExtension } from './serialize.js';

const globalForPrisma = globalThis;

function create() {
  const base = new PrismaClient({
    datasourceUrl: env.MAIN_DATABASE_URL,
    log: env.isProd ? ['error'] : ['error', 'warn'],
    transactionOptions: { maxWait: 5000, timeout: 20000 },
  });
  return base.$extends(plainResultsExtension);
}

/** Main DB client (app role, subject to RLS). Always use withTenant/withSystem for tenant tables. */
export const mainDb = globalForPrisma.__abaccoMainDb ?? create();
if (!env.isProd) globalForPrisma.__abaccoMainDb = mainDb;
