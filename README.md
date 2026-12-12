# Abacco All-in-One Billing & Business Management Platform

One multi-tenant SaaS for 15 business types. A shared **Core** (auth, tenancy, catalog, inventory, orders,
pricing/tax, payments, cash register, customers, staff, reports, subscriptions) plus four **engines** that
add industry features, with each platform defined by configuration, not separate apps:

| Engine | Platforms |
|---|---|
| food | Restaurant (full), Pub & Bar, Coffee shop, Juice center |
| retail | Supermarket (full), Hardware store (full), Sports store, Fruits & veggies |
| health | Dental clinic, Skin & cosmetic clinic, General clinic, Hospital (separate Health DB for PHI) |
| special | Hotel, Liquor wholesaler |

Plus a separate **Platform Admin** (Abacco staff; own login, token, MFA, hidden path) and an Electron
**Device Bridge** for receipt/kitchen printers, cash drawers and scales.

> Status and evidence: see [`VERIFICATION_REPORT.md`](VERIFICATION_REPORT.md) and [`CHECKLIST.md`](CHECKLIST.md).
> They list what is verified, what is built but not yet tested in a browser, and what is not implemented.

## Repository layout

```
backend/    Node 22 + Express 5 modular monolith (api, worker, cron), Prisma (Main DB + Health DB), Socket.IO
  src/core/       shared core features (routes → controller → service → repository)
  src/engines/    food | retail | health | special — plug into core via hooks/registries
  src/platform/   Platform Admin API (/platform/api/v1)
  src/sync/       offline/Bridge sync API (/sync/v1)
  prisma/main/    Main DB schema + migrations (schemas: platform, core, food, retail, special)
  prisma/health/  Health DB schema + migrations (schema: health — the only place PHI is stored)
  tests/          unit, integration and end-to-end API tests (vitest + supertest, real PostgreSQL)
frontend/   React 19 + Vite PWA (tenant app, POS screens, Platform Admin under src/platform)
  e2e/            browser end-to-end smoke test (headless Chrome via puppeteer-core)
bridge/     Electron tray app + local HTTPS service (printers, drawer, scale)
deploy/     Postgres bootstrap, compose env example
docs/       architecture, database, API (OpenAPI + generated endpoint index), security, compliance, runbooks, ADRs
```

## Quick start (local development)

Requirements: Node 22+, PostgreSQL 16, Redis 7 (optional in development), Chrome (only for `npm run e2e`).

```bash
# 1. Database roles and databases (PostgreSQL superuser)
psql -U postgres -f backend/scripts/init-local-db.sql
for db in abacco_main abacco_health abacco_main_test abacco_health_test; do psql -U postgres -c "CREATE DATABASE $db OWNER abacco_owner"; done

# 2. Backend
cp backend/.env.example backend/.env        # fill the CHANGE_ME values (see docs/deployment/environment.md)
npm --prefix backend ci
npm --prefix backend run db:setup           # generate clients, migrate both DBs, seed reference + demo data
npm --prefix backend run dev                # http://localhost:5001

# 3. Frontend
cp frontend/.env.example frontend/.env.local
npm --prefix frontend ci
npm --prefix frontend run dev               # http://localhost:5173  (Platform Admin: /abacco-hq)
```

Demo data (development only, never seeded in production unless `SEED_DEMO=true`):

| Who | Sign-in | Password |
|---|---|---|
| Business owner with one business of each of the 15 types | `owner@demo.abacco.test` | `Demo@12345` |
| Staff per business (`<role>.<platform>@demo.abacco.test`), PIN `1234` | e.g. `cashier.supermarket@demo.abacco.test` | `Staff@12345` |
| Platform Admin (at `/abacco-hq`) | `admin@abacco.test` | `Admin@12345` |

## Run everything in Docker

```bash
cp deploy/.env.compose.example .env     # replace every CHANGE_ME (openssl rand -base64 48)
docker compose up -d --build            # postgres, redis, migrate (one-shot), api, worker, cron, web
open http://localhost:8080
```

`web` is nginx serving the built app and proxying `/api`, `/platform/api`, `/sync`, `/webhooks` and `/socket.io`
to the API on the same origin. See [`docs/deployment/README.md`](docs/deployment/README.md) for Render and production notes.

## Tests and checks

```bash
npm run lint            # backend, frontend, bridge (includes the locked dependency rules)
npm test                # backend (real PostgreSQL test DBs), frontend unit tests, bridge tests
npm run build           # frontend production build
npm run e2e             # browser E2E against a running stack (E2E_BASE_URL, default http://127.0.0.1:5173)
npm run check:shared    # pricing/barcode/platform config copies are identical in backend and frontend
npm run docs:routes     # regenerate docs/api/endpoints.md
```

## Locked rules (enforced in code)

* Core never imports engines (ESLint); engines register hooks, widgets, jobs and sync sections.
* Platform Admin authentication is separate (own users, JWT secret and audience, refresh cookie, MFA).
* Every tenant record carries `accountId` + `businessId`; queries run in `withTenant()` which sets the
  PostgreSQL RLS context; the tenant comes from the signed-in user, never from a trusted client field.
* PHI is stored only in the Health DB; the Main DB receives amounts and ids only.
* Controllers hold no business logic; no feature reads another feature's repository (ESLint).
* Business types, modules, plans and permissions are configuration.
* Money and stock changes run in transactions with idempotency keys.

## Documentation

* Architecture: [`docs/architecture`](docs/architecture) · Database: [`docs/database`](docs/database)
* API: [`docs/api/openapi.yaml`](docs/api/openapi.yaml), [`docs/api/endpoints.md`](docs/api/endpoints.md)
* Security: [`docs/security/security-model.md`](docs/security/security-model.md)
* Health data: [`docs/compliance/health-data.md`](docs/compliance/health-data.md)
* Deployment and environment: [`docs/deployment`](docs/deployment)
* Runbooks: [`docs/runbooks`](docs/runbooks) · Decisions: [`docs/adr`](docs/adr)
* Device Bridge: [`bridge/README.md`](bridge/README.md)
