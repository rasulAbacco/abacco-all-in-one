import { mainDb } from './mainClient.js';
import { ForbiddenError } from '../errors/index.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function setTenant(tx, ctx) {
  if (!ctx?.businessId || !UUID.test(ctx.businessId)) throw new ForbiddenError('No business selected.', 'TENANT_REQUIRED');
  await tx.$executeRaw`SELECT set_config('app.business_id', ${ctx.businessId}, true), set_config('app.account_id', ${ctx.accountId ?? ''}, true)`;
}

/**
 * Moves an open withTenant transaction to another business of the same account (multi-branch stock transfer):
 * later statements run under that business's RLS. Callers must have checked the user's access to it first.
 */
export async function switchTenant(tx, ctx) { await setTenant(tx, ctx); }

/**
 * Runs fn(tx) in one transaction with the tenant set for PostgreSQL RLS.
 * Every read/write of tenant data goes through here (or withSystem for platform jobs).
 */
export function withTenant(ctx, fn, { client = mainDb, isolationLevel, timeout } = {}) {
  const opts = { ...(isolationLevel ? { isolationLevel } : {}), ...(timeout ? { timeout, maxWait: 10000 } : {}) };
  return client.$transaction(async (tx) => {
    await setTenant(tx, ctx);
    return fn(tx);
  }, Object.keys(opts).length ? opts : undefined);
}

/**
 * Privileged path for platform admin services, auth bootstrap and background jobs.
 * Sets app.rls_bypass inside its own transaction only. Never call with request-controlled flags.
 */
export function withSystem(fn, { client = mainDb, timeout } = {}) {
  return client.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`;
    return fn(tx);
  }, timeout ? { timeout, maxWait: 10000 } : undefined);
}
