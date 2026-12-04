import { mainDb } from '../shared/db/mainClient.js';
import { logger } from '../shared/logger/index.js';

/**
 * Scheduled jobs. Core registers its own jobs here; engines register theirs in register() so this file never
 * imports an engine. Each run takes a Postgres advisory lock (one runner at a time across instances) and is
 * recorded in platform.jobs_log for the Platform Admin monitoring screen.
 */
const jobs = new Map();
export function registerJob({ name, everyMinutes, run, timeoutMs = 10 * 60000 }) {
  jobs.set(name, { name, everyMinutes, run, timeoutMs });
}
export const listJobs = () => [...jobs.values()];

function lockKey(name) {
  let h = 0;
  for (const ch of `job:${name}`) h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0;
  return h;
}

export async function runJob(name, { now = new Date() } = {}) {
  const job = jobs.get(name);
  if (!job) throw new Error(`Unknown job ${name}`);
  return mainDb.$transaction(async (lockTx) => {
    const [{ locked }] = await lockTx.$queryRaw`SELECT pg_try_advisory_xact_lock(${lockKey(name)}) AS locked`;
    if (!locked) return { name, status: 'skipped', reason: 'already running' };
    const runRow = await mainDb.jobRun.create({ data: { queue: 'cron', name, status: 'running', attempts: 1 } });
    try {
      const result = await job.run({ now });
      await mainDb.jobRun.update({ where: { id: runRow.id }, data: { status: 'completed', finishedAt: new Date() } });
      return { name, status: 'completed', result };
    } catch (err) {
      logger.error({ err: err.message, job: name }, 'job failed');
      await mainDb.jobRun.update({ where: { id: runRow.id }, data: { status: 'failed', error: String(err.message).slice(0, 2000), finishedAt: new Date() } });
      return { name, status: 'failed', error: err.message };
    }
  }, { timeout: job.timeoutMs, maxWait: 10000 });
}
