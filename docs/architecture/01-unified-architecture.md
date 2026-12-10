# Unified architecture

Follows `Abacco_System_Architecture_Design.pdf` v1.0 and the locked master spec (2026-11-28).

```
 Shared Core  ──►  4 engines (food, retail, health, special)  ──►  15 platforms (config)
        │
  one Node/Express modular monolith (api, worker, cron processes)
        │
  Main DB (schemas: platform, core, food, retail, special)   Health DB (schema: health, PHI only)
        │
  Electron Device Bridge (local server + drivers), PWA offline (Dexie outbox)
```

## Processes
| Process | Entry | Purpose |
|---|---|---|
| API | `backend/src/server.js` | Express REST `/api/v1`, `/platform/api/v1`, `/sync/v1`, `/webhooks/:provider`, Socket.IO |
| Worker | `backend/src/worker.js` | Outbox publisher when `OUTBOX_PUBLISHER=worker` (events → Redis channel `abacco:events` → every API instance → Socket.IO rooms). Queue consumers (BullMQ) are not used yet; notifications are sent in-process. |
| Cron | `backend/src/cron.js` | Runs registered jobs on an interval under a Postgres advisory lock, logged to `platform.jobs_log`: subscription state machine + reminders, cleanup, liquor licence expiry, health revenue reconcile |
| Frontend | `frontend/` | One React/Vite SPA; lazy bundles per engine and for Platform Admin |
| Bridge | `bridge/` | Electron tray app, local HTTPS server (port 8443), device drivers, pairing |

## Request pipeline (backend)
`requestId → logger → helmet → cors → rateLimiter → body limits → authenticate → tenant → planGuard → moduleGuard → authorize(permission) → validate(zod) → controller → service → repository → errorHandler`

* **authenticate**: verifies access JWT (`aud=customer`, 15 min). Platform tokens (`aud=platform`, different secret) are rejected.
* **tenant**: reads `X-Business-Id`, loads `user_business_access(userId,businessId)` → 403 if missing. Sets `req.ctx = {accountId, businessId, userId, roleId, permissions, businessType, engine}`. The frontend never chooses the account; it is derived from the user.
* **planGuard**: subscription state (TRIAL, ACTIVE, GRACE, LIMITED, SUSPENDED). LIMITED allows only sell endpoints (`allowWhenLimited` route flag); SUSPENDED blocks all except owner billing/export → `402 PLAN_EXPIRED`.
* **moduleGuard(moduleKey)**: business must have module enabled (business-type defaults ∪ business_modules overrides ∩ plan entitlements).
* **authorize(permissionKey)**: `<module>.<resource>.<action>`; role levels; owner (`*`).
* Every service call that touches tenant data runs inside `withTenant(ctx, fn)` → one Prisma interactive transaction that runs `set_config('app.business_id', …, true)` and `app.account_id`; PostgreSQL RLS policies enforce it again.

## Module anatomy
Backend feature: `x.routes.js, x.controller.js (HTTP only), x.service.js (rules, transactions, events), x.repository.js (Prisma only), x.validation.js (Zod), x.events.js, x.permissions.js, x.test.js`.
Frontend: `src/shared` (API client, auth, UI kit, hooks, POS components, Bridge client), `src/pages` (auth + config-driven back office), `src/engines/<engine>` (engine screens, lazy-loaded), `src/platform` (Platform Admin app with its own client), `src/offline` (Dexie snapshot + outbox).

Dependency rules (enforced by ESLint `no-restricted-imports` in backend and frontend): core, platform, sync, jobs and sockets never import engines (engines plug in through registries: order hooks, dashboard widgets, provisioning hooks, jobs, snapshot sections); no feature imports another feature's repository (cross-feature access goes through services, e.g. `orderRecords`, `dashboardQueries`); in the frontend only the router imports engine screens.

## Configuration over code
`backend/src/shared/config/` and `frontend/src/shared/config/` hold `businessTypes.js` (15 types → engine, default modules, theme, default roles), `modules.js` (module catalogue, dependencies, which plans include them), `permissions.js` (permission catalogue), `plans.js` (seeded plans), `navigation.js` (menus per business type generated from enabled modules).

## Money, tax and pricing
Integer cents everywhere (BIGINT columns, converted to JS numbers by the db client extension). One pricing engine (`shared/pricing`) shared by frontend and backend (copied file, test asserts identical): line subtotal → line discount → bill discount allocated by largest remainder → tax per component (exclusive or inclusive) → service charge → rounding. The server **recomputes every bill** and rejects client totals that differ.

## Idempotency and numbers
POSTs that create money/stock records require `Idempotency-Key`; stored in `idempotency_keys` (48 h) with request hash; replay returns the stored response; same key + different body → 409. Human numbers from `number_sequences` with `SELECT … FOR UPDATE` (`ORD-000045`, `INV-000123`); offline numbers use the device prefix.

## Events
Domain events written to `outbox_events` in the same transaction; the worker publishes them to Socket.IO rooms (`business:{id}`, `business:{id}:station:{stationId}`), notifications and summaries. If Redis is down the API keeps working; the outbox drains later.

## Platform Admin
Separate route tree `/platform/api/v1`, separate `platform_users` table, separate JWT secret and audience, mandatory TOTP MFA (can be relaxed only in development via env), optional IP allowlist, hidden frontend path `VITE_PLATFORM_PATH`. Impersonation issues a short-lived customer token with an `act` claim, written to `internal_audit_logs`.

## Healthcare
Health DB is a separate PostgreSQL database with its own Prisma client and migrations. Health services write `phi_access_logs` for each read/write. Main DB receives only `revenue_entries` (no patient data). Health modules are disabled in production unless `HEALTH_ENABLED=true` (HIPAA workspace/BAA gate).

## Offline
Level 1: PWA (Workbox) caches the shell; Dexie caches catalog, taxes, tables; writes go to an outbox with idempotency keys and device-prefixed numbers; status pill shows online/offline and pending count. Level 2: Device Bridge runs the backend modules locally and syncs via `/sync/v1/push|pull|snapshot` with change-log cursors.
