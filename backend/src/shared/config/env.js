import { z } from 'zod';
import { existsSync } from 'node:fs';

if (!process.env.VITEST && existsSync('.env')) process.loadEnvFile('.env');

const bool = (d) => z.preprocess((v) => (v === undefined || v === '' ? d : String(v) === 'true'), z.boolean());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5001),
  APP_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  MAIN_DATABASE_URL: z.string().min(1),
  HEALTH_DATABASE_URL: z.string().min(1),
  HEALTH_ENABLED: bool(true),
  // Lets sign-up and Add business pick platforms that are still coming soon (tests, internal demos). Off in production.
  ALLOW_COMING_SOON_PLATFORMS: bool(false),
  REDIS_URL: z.string().optional().default(''),
  JWT_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  PLATFORM_JWT_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().default(30),
  ENCRYPTION_KEYS: z.string().min(10),
  PLATFORM_PATH: z.string().default('/abacco-hq'),
  PLATFORM_IP_ALLOWLIST: z.string().optional().default(''),
  PLATFORM_MFA_REQUIRED: bool(true),
  STRIPE_SECRET_KEY: z.string().optional().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(''),
  STRIPE_API_BASE: z.string().url().default('https://api.stripe.com'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().default('Abacco <no-reply@example.com>'),
  SMS_PROVIDER: z.string().default('log'),
  STORAGE_DRIVER: z.enum(['local', 'r2']).default('local'),
  STORAGE_PREFIX: z.string().max(60).default('abacco'),
  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_BUCKET: z.string().optional().default(''),
  R2_ENDPOINT: z.string().optional().default(''),
  R2_PUBLIC_URL: z.string().optional().default(''),
  STORAGE_LOCAL_DIR: z.string().default('./storage'),
  SENTRY_DSN: z.string().optional().default(''),
  LOG_LEVEL: z.string().default('info'),
  OUTBOX_PUBLISHER: z.enum(['inprocess', 'worker', 'off']).default('inprocess'),
});

// Short names some Cloudflare guides use (R2_ACCESS_KEY / R2_SECRET_KEY) are accepted too.
const source = { ...process.env, R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY, R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY || process.env.R2_SECRET_KEY };
const parsed = schema.safeParse(source);
if (!parsed.success) {
  const fields = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${fields}`);
}
if (parsed.data.STORAGE_DRIVER === 'r2') {
  const missing = ['R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'].filter((k) => !parsed.data[k]);
  if (!parsed.data.R2_ACCOUNT_ID && !parsed.data.R2_ENDPOINT) missing.push('R2_ACCOUNT_ID');
  if (missing.length) throw new Error(`STORAGE_DRIVER=r2 needs ${missing.join(', ')}`);
}

export const env = Object.freeze({
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
  corsOrigins: parsed.data.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  platformIpAllowlist: parsed.data.PLATFORM_IP_ALLOWLIST.split(',').map((s) => s.trim()).filter(Boolean),
});
