import { defineConfig } from 'vitest/config';
import { randomBytes } from 'node:crypto';

const pg = (role, pass, db) => `postgresql://${role}:${pass}@${process.env.TEST_PG_HOST || 'localhost'}:5432/${db}`;
const secret = () => randomBytes(48).toString('base64');

// Test databases are separate from development; URLs can be overridden in CI via TEST_* variables.
const env = {
  NODE_ENV: 'test',
  MAIN_DATABASE_URL: process.env.TEST_MAIN_DATABASE_URL || `${pg('abacco_app', 'abacco_app_dev', 'abacco_main_test')}?schema=core`,
  HEALTH_DATABASE_URL: process.env.TEST_HEALTH_DATABASE_URL || `${pg('abacco_app', 'abacco_app_dev', 'abacco_health_test')}?schema=health`,
  MIGRATION_MAIN_URL: process.env.TEST_MIGRATION_MAIN_URL || `${pg('abacco_owner', 'abacco_owner_dev', 'abacco_main_test')}?schema=core`,
  MIGRATION_HEALTH_URL: process.env.TEST_MIGRATION_HEALTH_URL || `${pg('abacco_owner', 'abacco_owner_dev', 'abacco_health_test')}?schema=health`,
  JWT_SECRET: secret(), JWT_REFRESH_SECRET: secret(), PLATFORM_JWT_SECRET: secret(),
  ENCRYPTION_KEYS: `v1:${randomBytes(32).toString('base64')}`,
  STRIPE_WEBHOOK_SECRET: `whsec_${randomBytes(16).toString('hex')}`, PLATFORM_MFA_REQUIRED: 'true', HEALTH_ENABLED: 'true', ALLOW_COMING_SOON_PLATFORMS: 'true', REDIS_URL: '', OUTBOX_PUBLISHER: 'off', LOG_LEVEL: 'silent',
};
Object.assign(process.env, env);

export default defineConfig({
  test: {
    env,
    globalSetup: ['./tests/helpers/globalSetup.js'],
    include: ['tests/**/*.test.js', 'src/**/*.test.js'],
    pool: 'forks',
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 120000,
  },
});
