#!/usr/bin/env node
// Release step (docker compose `migrate` service, Render pre-deploy): migrate both databases, then load
// reference data (plans, platforms) and the first Platform Admin if configured. Demo data only when SEED_DEMO=true.
import { spawnSync } from 'node:child_process';

const run = (args) => {
  const r = spawnSync(process.execPath, args, { stdio: 'inherit', env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run(['scripts/migrate.js', 'main']);
run(['scripts/migrate.js', 'health']);
run(['prisma/seed/index.js']);
