import { mainDb } from '../../shared/db/mainClient.js';

/** Aggregates API usage per day and route template (Platform Admin → API usage). Buffered, flushed every 30 s. */
const buffer = new Map();
export function usageMetrics(req, res, next) {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const route = `${req.method} ${(req.baseUrl || '') + (req.route?.path || '')}`.slice(0, 120);
    if (!req.route) return;
    const ms = Number((process.hrtime.bigint() - started) / 1000000n);
    const cur = buffer.get(route) || { count: 0, errors: 0, totalMs: 0 };
    cur.count += 1; cur.totalMs += ms; if (res.statusCode >= 500) cur.errors += 1;
    buffer.set(route, cur);
  });
  next();
}

export async function flushUsage() {
  if (!buffer.size) return;
  const day = new Date(new Date().toISOString().slice(0, 10));
  const entries = [...buffer.entries()];
  buffer.clear();
  for (const [route, v] of entries) {
    await mainDb.$executeRaw`INSERT INTO platform.api_usage_daily (day, route, count, errors, total_ms) VALUES (${day}, ${route}, ${v.count}, ${v.errors}, ${v.totalMs})
      ON CONFLICT (day, route) DO UPDATE SET count = platform.api_usage_daily.count + EXCLUDED.count, errors = platform.api_usage_daily.errors + EXCLUDED.errors, total_ms = platform.api_usage_daily.total_ms + EXCLUDED.total_ms`.catch(() => {});
  }
}
if (!process.env.VITEST) setInterval(() => { flushUsage(); }, 30000).unref();
