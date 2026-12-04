# Deployment

## Topology
```
browser / POS PC ──HTTPS──► web (nginx: SPA + same-origin proxy) ──► api (Express, Socket.IO)
                                                                     ├─ worker (outbox → Redis pub/sub)
                                                                     ├─ cron (scheduled jobs, advisory locks)
                                                                     ├─ PostgreSQL: abacco_main (no PHI) + abacco_health (PHI)
                                                                     └─ Redis (Socket.IO adapter, events, rate-limit/cache)
POS PC ── Device Bridge (127.0.0.1:8443) ── printers / drawer / scale
```
The web app and API must share an origin (refresh cookies are SameSite=Strict, path-scoped). nginx in the
`web` image proxies `/api`, `/platform/api`, `/sync`, `/webhooks`, `/socket.io` to `API_UPSTREAM`.

## Docker Compose (single server, staging, evaluation)
1. `cp deploy/.env.compose.example .env` and replace every `CHANGE_ME` (secrets: `openssl rand -base64 48`; `ENCRYPTION_KEYS=v1:$(openssl rand -base64 32)`).
2. `docker compose up -d --build`. The one-shot `migrate` service applies both databases' migrations and loads reference data (plans, platforms) and the first Platform Admin when `PLATFORM_ADMIN_EMAIL` and a 14+ character `PLATFORM_ADMIN_PASSWORD` are set.
3. Put a TLS-terminating proxy (Caddy, Traefik, a cloud load balancer) in front of port 8080 and set `APP_URL` to the public https URL.
4. Optional demo data (never on production data): `docker compose run --rm -e SEED_DEMO=true migrate`.

Images: `backend/Dockerfile` (distroless Node 22, non-root, healthcheck) and `frontend/Dockerfile` (nginx). Behind a TLS-inspecting proxy, build with `--secret id=ca,src=<ca.pem>`.

## Render
`render.yaml` defines two Postgres databases, Redis, the API (with `preDeployCommand: scripts/release.js` and a persistent disk for uploads), the worker, the cron worker and the web service. After the first deploy:
1. Connect to each database as the owner and run `deploy/postgres-init.sql`-equivalent statements to create the `abacco_app` role (NOBYPASSRLS) and grant CONNECT; set `MAIN_DATABASE_URL`/`HEALTH_DATABASE_URL` to the app role and `MIGRATION_*` to the owner role.
2. Fill the `sync: false` variables in the dashboard. Set `API_UPSTREAM` on the web service to the API's private address.
3. For Health platforms, only deploy on infrastructure covered by signed BAAs (see `docs/compliance/health-data.md`).

## Release procedure
`scripts/release.js` = migrate Main DB → migrate Health DB → seed reference data. Migrations are forward-only and run before the new API version starts. See `docs/runbooks/release-and-rollback.md`.

## Scaling notes
* API is stateless; run several instances with `OUTBOX_PUBLISHER=worker` and one worker so events are relayed through Redis to every instance.
* Cron can run more than once safely (each job takes a Postgres advisory lock).
* Connection budget: each process opens two Prisma pools (Main + Health). Use PgBouncer in transaction mode if instance counts grow.
