# Security model

What is implemented and where. Items marked **not implemented** are gaps, not claims.

## Identity and sessions
| Control | Implementation |
|---|---|
| Password hashing | Argon2id (`@node-rs/argon2`) for user, staff PIN and Platform Admin passwords; timing-equalised unknown-user path |
| Access token | JWT HS256, 15 min, audience `customer` (tenant) / `platform` (admin, different secret) / `device` (Bridge, 30 days, revocable by token version) |
| Refresh token | Opaque, hashed at rest, httpOnly + Secure (production) + SameSite=Strict cookie scoped to `/api/v1/auth` (`/platform/api/v1/auth` for admins); rotated on each use; reuse of a rotated token revokes the family |
| Access token storage (browser) | Memory only; never localStorage. Business id (not secret) is in localStorage |
| CSRF | Cookie endpoints require `X-Requested-With: abacco`; SameSite=Strict; CORS allowlist |
| MFA | TOTP + one-time backup codes (hashed) for tenant users; mandatory for Platform Admins (`PLATFORM_MFA_REQUIRED`), with forced setup on first sign-in |
| Brute force | Per-IP rate limits (auth 30/15 min, platform 20/15 min, API 600/min) + account lockout after repeated failures |
| Staff PIN / manager override | PIN hashed per business; sensitive actions return `OVERRIDE_REQUIRED`; a manager approves with PIN, producing a short-lived single-use override token (audited) |
| Impersonation | Platform Admin only, reason required, time-boxed, audited on both sides; credential/MFA changes blocked while impersonating |

## Tenancy and authorisation
* The tenant is derived from the authenticated user + `X-Business-Id`, checked against `user_business_access` on every request; a body/query `businessId` is never trusted.
* All tenant tables carry `account_id` and `business_id`; every service call runs inside `withTenant()` (one transaction that sets `app.business_id`/`app.account_id`), and PostgreSQL **row-level security with FORCE** applies to the app role (`abacco_app`, `NOBYPASSRLS`). Migrations run as a separate owner role.
* RBAC: permissions `<module>.<resource>.<action>`, roles per business, plan modules and business-type modules gate routes (`moduleGuard`), subscription state gates writes (`planGuard`: LIMITED allows selling only, SUSPENDED blocks).
* Two-tenant isolation tests: `backend/tests/integration` (cross-tenant reads/writes return 403/404; RLS blocks raw queries without context).

## Data protection
* AES-256-GCM with versioned keys (`ENCRYPTION_KEYS=v1:...,v2:...`) for MFA secrets, integration credentials and patient insurance data.
* PHI only in the Health DB (separate database and connection); Main DB receives amounts and opaque ids (see `docs/compliance/health-data.md`).
* Log redaction (pino `redact`): authorization headers, cookies, passwords, PINs, tokens, card fields, PHI fields.
* Card data: never collected or stored; card tenders record method, amount, last 4 and the processor reference only.
* Responses under `/api/v1/health` send `Cache-Control: no-store`; the PWA never caches API responses or patient data.

## Transport and headers
* helmet defaults on the API; nginx (web container) adds CSP (`default-src 'self'`), `X-Frame-Options: DENY`, `nosniff`, referrer and permissions policies.
* TLS terminates at the platform (Render) or your reverse proxy; the Bridge serves HTTPS on 127.0.0.1 with a per-install certificate.

## Integrity
* Idempotency keys on money and stock writes (stored with the response; replays return the original result); offline sales are idempotent on `clientId`.
* Server-side repricing: client totals are ignored for sales, including offline pushes.
* Append-only audit log (tenant) and internal audit log (Platform Admin); PHI access log (Health DB, append-only).
* Stripe webhook: signature + timestamp tolerance check, events stored once by id.

## Device Bridge
* Listens on 127.0.0.1 only; requires an allowed browser Origin and the per-pairing key (`X-Bridge-Key`, hash stored); pairing uses a one-time 8-character code with a short TTL; device token stored with OS encryption (Electron `safeStorage`); unpairing in Abacco revokes it at the next heartbeat.

## Not implemented / known gaps
* Breached-password screening, WebAuthn/passkeys, SSO/SAML.
* Malware scanning of uploaded files; object storage drivers (only local disk storage exists).
* Centralised error tracking (`SENTRY_DSN` is reserved, not wired), SIEM export.
* Automated dependency/container scanning in CI beyond `npm audit` (add e.g. Trivy/CodeQL).
* An external penetration test has not been performed.
