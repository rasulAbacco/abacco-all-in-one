/**
 * Seeds reference data (plans, platforms, engines, integrations) and, outside production, demo data:
 *   Platform admin: admin@abacco.test / Admin@12345 (override with PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_PASSWORD)
 *   Demo owner:     owner@demo.abacco.test / Demo@12345 — one business for each of the 14 platforms
 * Run: npm run db:seed   (uses MIGRATION_MAIN_URL / MIGRATION_HEALTH_URL privileged roles)
 */
import { PrismaClient as MainClient } from '../../generated/main/index.js';
import { PrismaClient as HealthClient } from '../../generated/health/index.js';
import { seedPlatform } from './platform.seed.js';
import { seedPlatformAdmin, seedDemo } from './demo.seed.js';

const main = new MainClient({ datasourceUrl: process.env.MIGRATION_MAIN_URL || process.env.MAIN_DATABASE_URL });
const health = new HealthClient({ datasourceUrl: process.env.MIGRATION_HEALTH_URL || process.env.HEALTH_DATABASE_URL });

try {
  await seedPlatform(main);
  console.log('✓ platform reference data');
  await seedPlatformAdmin(main);
  console.log('✓ platform admin');
  if (process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO === 'true') {
    const summary = await seedDemo(main, health);
    console.log('✓ demo data', summary);
  }
} catch (err) {
  console.error('Seed failed:', err);
  process.exitCode = 1;
} finally {
  await main.$disconnect();
  await health.$disconnect();
}
