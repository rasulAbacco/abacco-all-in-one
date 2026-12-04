import { env } from './shared/config/env.js';
import { logger } from './shared/logger/index.js';
import { mainDb } from './shared/db/mainClient.js';
import { healthDb } from './shared/db/healthClient.js';
import { registerCoreJobs } from './jobs/core.jobs.js';
import { registerEngineProvisioning } from './engines/provisioning.js';
import { listJobs, runJob } from './jobs/registry.js';

/**
 * Scheduler process (`npm run cron`). Runs each registered job on its interval. Safe to run more than one copy:
 * every run takes an advisory lock. `node src/cron.js --once <job>` runs a single job and exits (ops / tests).
 */
registerCoreJobs();
registerEngineProvisioning();

const args = process.argv.slice(2);
if (args[0] === '--once') {
  const names = args[1] ? [args[1]] : listJobs().map((j) => j.name);
  for (const n of names) logger.info(await runJob(n), 'job run');
  await Promise.allSettled([mainDb.$disconnect(), healthDb.$disconnect()]);
  process.exit(0);
}

const timers = [];
for (const job of listJobs()) {
  const tick = async () => { const r = await runJob(job.name).catch((err) => ({ status: 'failed', error: err.message })); logger.info({ job: job.name, ...r }, 'job run'); };
  timers.push(setTimeout(tick, 5000));
  timers.push(setInterval(tick, job.everyMinutes * 60000));
}
logger.info({ jobs: listJobs().map((j) => `${j.name}@${j.everyMinutes}m`), env: env.NODE_ENV }, 'cron started');

async function shutdown() {
  timers.forEach((t) => clearTimeout(t));
  await Promise.allSettled([mainDb.$disconnect(), healthDb.$disconnect()]);
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
