# Verification report — Abacco All-in-One

Date: 2026-11-28. Everything below was run in the build environment (Linux, Node 22, PostgreSQL 16, Redis 7, headless Chrome, Docker). "Verified" means a test or a scripted run passed; it does not mean audited or certified.

## Results of the final run
| Suite | Command | Result |
|---|---|---|
| Backend unit, integration, security, API-level E2E (Main + Health DB, real PostgreSQL with RLS) | `cd backend && npm test` | **123 / 123 passed** (14 files) |
| Backend lint (incl. locked-structure import rules) | `npm run lint` | clean |
| Frontend unit/component | `cd frontend && npm test` | **15 / 15 passed** (6 files) |
| Frontend lint (incl. engine-import rule) / production build | `npm run lint`, `npm run build` | clean / OK (PWA service worker generated) |
| Browser E2E, headless Chrome, production build + API + demo seed | `E2E_BASE_URL=http://127.0.0.1:4173 npm run e2e` | **13 / 13 steps passed** (re-run after the last code change; earlier 3 consecutive runs also 13/13) |
| Same browser E2E against the Docker Compose stack (nginx, distroless API, worker, cron) | `E2E_BASE_URL=http://127.0.0.1:8080 npm run e2e` | **13 / 13** (websocket upgrade through nginx confirmed) |
| Device Bridge | `cd bridge && npm test && npm run lint` | **9 / 9 passed**, clean |
| Shared config copies in sync | `node scripts/sync-shared.js --check` | OK |
| Fresh checkout from the ZIP | `npm ci`, `prisma:generate`, frontend `npm run build`, backend `npm run lint`, API module import | OK |

No test was skipped or disabled.

### Backend test files
`unit/pricing`, `unit/zod-helpers`, `integration/auth`, `integration/sales`, `integration/catalog-inventory`, `integration/back-office`, `integration/platform-admin`, `integration/realtime-sync-jobs`, `security/permissions`, `security/tenant-isolation`, `e2e/supermarket.workflow`, `e2e/restaurant.workflow`, `e2e/special.workflow`, `e2e/health.workflow`.

## Critical workflows verified end to end in a browser
1. **Supermarket**: owner sign-in → pick business → open till with float → add two items → cash payment → receipt → sale visible in Sales & returns.
2. **Restaurant**: sign-in → open till → open a free table → dishes with add-ons → send to kitchen → KDS Accept / Start / Ready → Tables → Bill & pay cash → table freed.
3. **Platform Admin**: separate sign-in at the hidden path → accounts list + detail → subscriptions and plans pages → a tenant token is refused (401) by the Platform API.

API-level E2E tests additionally cover: refunds and stock return, cash sessions with over/short, split bills, discounts with manager override, transfers/merges, stock counts and transfers, purchase orders, hotel stays and folios, liquor licence-gated sales and deliveries, the full health workflow (patients → appointments → signed notes → invoices → idempotent payments → PHI-free revenue in Main DB → PHI access log), tenant isolation (cross-tenant access 403/404, RLS blocks raw queries), Platform Admin/tenant token separation, refresh-token reuse revocation, MFA, lockout, offline sync idempotency and server repricing.

## Built but NOT verified in a browser
* Restaurant billing screen: line void, discounts, bill split (API-tested only).
* Retail POS barcode scanner input, weighed items via scale, held sales.
* Phase-2 platform screens (pub/bar, coffee, juice, hardware, sports, fruits & veggies, hotel front desk, liquor wholesaler, dental/skin/general clinic, hospital): APIs tested, UIs build and lint but were not clicked through.
* Offline mode in a real browser (outbox is unit-tested with fake IndexedDB; sync API is integration-tested).
* MFA enrolment UI (tenant and Platform Admin forced setup); MFA itself is API-tested.
* `render.yaml` (not deployed) and the GitHub Actions workflow (each step run locally, never on GitHub).
* Device Bridge with physical printers, drawers or scales (tested with network/file/console printer simulations, simulated scale, and real API pairing/print/heartbeat). The Electron installer was not built or signed.

## Not implemented (by design for this delivery, or gaps)
* Object storage (R2/S3): only local-disk storage; use a persistent volume.
* SMS providers (only a logging driver), Sentry/error tracking (`SENTRY_DSN` reserved), BullMQ queues (outbox worker + cron are used instead).
* Platform Admin UI for announcements, support tickets and impersonation (impersonation exists in the API, audited).
* A UI to edit platform/engine configuration (config lives in code: `shared/platforms`).
* Card-present payment terminal integrations; card tenders record a reference only. Stripe is used for Abacco subscriptions.
* Breached-password checks, WebAuthn/SSO, malware scanning of uploads, external penetration test.

## Compliance
No regulatory certification (HIPAA, PCI DSS, GDPR, SOC 2 or local equivalents) is claimed. The code provides technical safeguards (separate Health DB, PHI access log, break-glass, encryption of sensitive fields, log redaction, no card data storage); certification needs risk assessments, policies, BAAs and audits — see `docs/compliance/health-data.md` and `docs/security/security-model.md`.

## Packaging
`abacco-all-in-one-production.zip` is built with `git archive` from the committed tree: no `node_modules`, build output, generated Prisma clients, `.env` files, logs or storage. Only `.env.example` files with placeholders are included (checked by the scan in the packaging step).
