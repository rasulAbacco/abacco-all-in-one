# Environment variables

Backend (`backend/.env.example` is the template; validated at boot by `src/shared/config/env.js`, the process refuses to start on invalid values).

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | yes | `production` enables Secure cookies and production behaviour |
| `PORT` | no (5001) | API port |
| `APP_URL`, `CORS_ORIGINS` | yes | Public app URL; comma-separated allowed browser origins |
| `MAIN_DATABASE_URL` | yes | Main DB as the **app role** (RLS enforced) |
| `HEALTH_DATABASE_URL` | yes | Health DB as the app role |
| `MIGRATION_MAIN_URL`, `MIGRATION_HEALTH_URL` | for migrate/seed | Owner role URLs (migrations, seed) |
| `HEALTH_ENABLED` | no (true) | `false` removes all health routes |
| `REDIS_URL` | prod: yes | Socket.IO adapter, event relay, caches |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`, `PLATFORM_JWT_SECRET` | yes (32+ chars) | Separate signing secrets for tenant, refresh and Platform Admin tokens |
| `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_DAYS` | no (15m / 30) | Session lifetimes |
| `ENCRYPTION_KEYS` | yes | `v1:<base64 32 bytes>[,v2:...]`; first key encrypts, all decrypt (rotation) |
| `PLATFORM_PATH` | no (`/abacco-hq`) | Hidden Platform Admin path (match `VITE_PLATFORM_PATH`) |
| `PLATFORM_IP_ALLOWLIST` | no | Comma-separated IPs/CIDRs allowed to call the Platform Admin API |
| `PLATFORM_MFA_REQUIRED` | no (true) | Force MFA for Platform Admins |
| `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD` | first deploy | Creates the first Platform Admin (production requires 14+ chars) |
| `OUTBOX_PUBLISHER` | no (`inprocess`) | `worker` when running several API instances + the worker |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | optional | Abacco subscription billing via Stripe |
| `SMTP_*`, `MAIL_FROM` | optional | Transactional email (password reset, expiry reminders) |
| `SMS_PROVIDER` | no (`log`) | Only `log` is implemented |
| `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR` | no (`local`) | Uploads; only local disk is implemented (mount a persistent volume) |
| `LOG_LEVEL` | no (info) | pino level |
| `SENTRY_DSN` | no | Reserved; error tracking is **not wired** yet |
| `SEED_DEMO` | no | `true` seeds demo businesses even in production (never on real data) |

Frontend (`frontend/.env.example`). Everything is compiled into the public bundle: **never put secrets here.**

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Leave empty for same-origin (recommended) |
| `VITE_DEV_API_TARGET` | Dev/preview proxy target |
| `VITE_PLATFORM_PATH` | Hidden Platform Admin path |
| `VITE_BRIDGE_URL` | Local Device Bridge URL (default `https://localhost:8443`) |

Bridge (`bridge/.env.example` for the CLI; the desktop app keeps the same keys in its settings file): `BRIDGE_API_URL`, `BRIDGE_PORT`, `BRIDGE_ALLOWED_ORIGINS`, `BRIDGE_RECEIPT_PRINTER`, `BRIDGE_KITCHEN_PRINTER`, `BRIDGE_LABEL_PRINTER`, `BRIDGE_SCALE`, `BRIDGE_PAPER_CHARS`.

Compose (`deploy/.env.compose.example`): database role passwords, the secrets above, `APP_URL`, `WEB_PORT`.
