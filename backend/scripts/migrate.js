#!/usr/bin/env node
// Runs Prisma migrations for one database with the privileged MIGRATION_* URL.
// Usage: node scripts/migrate.js <main|health> [dev]
// Calls the Prisma CLI through the current Node binary (works in the distroless image, which has no npx/shell).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const [db = 'main', mode = 'deploy'] = process.argv.slice(2);
if (!['main', 'health'].includes(db)) throw new Error('db must be main or health');
if (existsSync('.env')) process.loadEnvFile('.env');
const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
const schema = `prisma/${db}/schema`;
const args = mode === 'dev' ? ['migrate', 'dev', '--schema', schema] : ['migrate', 'deploy', '--schema', schema];
const result = spawnSync(process.execPath, [prismaCli, ...args], { stdio: 'inherit', env: process.env });
process.exit(result.status ?? 1);
