import { spawnSync } from 'node:child_process';

/**
 * Applies pending migrations to both test databases (non-destructive) and loads platform reference data.
 * Tests create their own uniquely named tenants, so no reset is needed between runs.
 */
export default async function setup() {
  for (const db of ['main', 'health']) {
    const r = spawnSync('npx', ['prisma', 'migrate', 'deploy', '--schema', `prisma/${db}/schema`], { env: process.env, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`migrate deploy ${db} failed: ${r.stderr || r.stdout}`);
  }
  const { PrismaClient } = await import('../../generated/main/index.js');
  const { seedPlatform } = await import('../../prisma/seed/platform.seed.js');
  const db = new PrismaClient({ datasourceUrl: process.env.MIGRATION_MAIN_URL });
  await seedPlatform(db);
  await db.$disconnect();
}
