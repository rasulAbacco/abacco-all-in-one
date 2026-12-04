import os from 'node:os';
import { mainDb } from '../../shared/db/mainClient.js';
import { healthDb } from '../../shared/db/healthClient.js';
import { withSystem } from '../../shared/db/transaction.js';
import { getRedis } from '../../shared/cache/redis.js';
import { toPlain } from '../../shared/db/serialize.js';
import { cursorArgs, paginate } from '../../shared/utils/pagination.js';

const startedAt = new Date();
const since = (h) => new Date(Date.now() - h * 3600000);

/** Jobs, errors, API usage, database health, backups and process info for Platform Admin → System. */
export const monitoringService = {
  jobs: ({ limit, cursor, status, queue }) => withSystem(async (tx) => {
    const page = paginate(await tx.jobRun.findMany({ where: { ...(status ? { status } : {}), ...(queue ? { queue } : {}) }, orderBy: [{ startedAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }) }), limit);
    const summary = await tx.jobRun.groupBy({ by: ['queue', 'status'], where: { startedAt: { gte: since(24) } }, _count: true });
    return { ...page, summary: summary.map((s) => ({ queue: s.queue, status: s.status, count: s._count })) };
  }),
  errors: ({ limit, cursor, code }) => withSystem(async (tx) => {
    const page = paginate(await tx.errorEvent.findMany({ where: code ? { code } : {}, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }) }), limit);
    const byCode = await tx.errorEvent.groupBy({ by: ['code'], where: { createdAt: { gte: since(24) } }, _count: true });
    return { ...page, last24h: byCode.map((b) => ({ code: b.code, count: b._count })) };
  }),
  apiUsage: ({ days = 7 }) => withSystem(async (tx) => {
    const rows = await tx.apiUsageDaily.findMany({ where: { day: { gte: new Date(Date.now() - days * 86400000) } }, orderBy: [{ day: 'desc' }, { count: 'desc' }], take: 500 });
    const byDay = {};
    for (const r of rows) { const d = r.day.toISOString().slice(0, 10); byDay[d] ||= { day: d, requests: 0, errors: 0, totalMs: 0 }; byDay[d].requests += r.count; byDay[d].errors += r.errors; byDay[d].totalMs += r.totalMs; }
    return { data: { days: Object.values(byDay).map((d) => ({ ...d, avgMs: d.requests ? Math.round(d.totalMs / d.requests) : 0 })), topRoutes: rows.slice(0, 50).map((r) => ({ day: r.day, route: r.route, count: r.count, errors: r.errors, avgMs: r.count ? Math.round(r.totalMs / r.count) : 0 })) } };
  }),
  async dbHealth() {
    const check = async (db, name) => {
      const t = Date.now();
      try {
        const [size] = toPlain(await db.$queryRaw`SELECT pg_database_size(current_database())::bigint AS bytes, current_database() AS name`);
        const [conn] = toPlain(await db.$queryRaw`SELECT COUNT(*)::int AS connections FROM pg_stat_activity WHERE datname = current_database()`);
        const migrations = toPlain(await db.$queryRaw`SELECT migration_name AS name, finished_at AS "finishedAt" FROM _prisma_migrations ORDER BY started_at DESC LIMIT 5`.catch(() => []));
        return { name, ok: true, latencyMs: Date.now() - t, sizeBytes: size.bytes, database: size.name, connections: conn.connections, migrations };
      } catch (err) { return { name, ok: false, latencyMs: Date.now() - t, error: err.message.slice(0, 200) }; }
    };
    const tables = toPlain(await mainDb.$queryRaw`SELECT schemaname || '.' || relname AS table, n_live_tup::bigint AS rows FROM pg_stat_user_tables ORDER BY n_live_tup DESC LIMIT 15`);
    const redis = getRedis();
    let redisStatus = 'not_configured';
    if (redis) { try { await redis.ping(); redisStatus = 'ok'; } catch { redisStatus = 'error'; } }
    return { data: { main: await check(mainDb, 'main'), health: await check(healthDb, 'health'), largestTables: tables, redis: redisStatus } };
  },
  backups: () => withSystem(async (tx) => ({ data: (await tx.platformSetting.findUnique({ where: { key: 'backup' } }))?.value ?? { status: 'unknown', note: 'No backup status has been reported. Configure the managed database backup and the backup runbook.' } })),
  system: () => ({ data: { startedAt, uptimeSeconds: Math.round(process.uptime()), node: process.version, memory: { rssMb: Math.round(process.memoryUsage().rss / 1048576), heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1048576) }, load: os.loadavg(), hostname: os.hostname(), env: process.env.NODE_ENV, version: process.env.APP_VERSION || 'dev' } }),
};
