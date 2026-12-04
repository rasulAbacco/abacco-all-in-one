# Backup and restore

Two databases, backed up **separately** (the Health DB contains PHI: its backups need BAA-covered storage and stricter access).

## Backups
* Managed Postgres (Render, RDS, etc.): enable daily backups + point-in-time recovery for both databases.
* Self-hosted (compose):
  ```bash
  docker compose exec -T postgres pg_dump -U postgres -Fc abacco_main   > main-$(date +%F).dump
  docker compose exec -T postgres pg_dump -U postgres -Fc abacco_health > health-$(date +%F).dump
  ```
  Encrypt (e.g. `age`/`gpg`) before copying off-host. Also back up the uploads volume (`storage`).
* Keep `ENCRYPTION_KEYS` in your secret manager: encrypted columns (MFA secrets, integration credentials, insurance data) are unreadable without them. **A database backup without the keys is not a full backup.**

## Restore (drill quarterly)
1. Stop `api`, `worker`, `cron` (`docker compose stop api worker cron`).
2. `pg_restore --clean --if-exists -U postgres -d abacco_main main-YYYY-MM-DD.dump` (same for health).
3. Re-apply grants for `abacco_app` if the dump did not include roles (`deploy/postgres-init.sql`).
4. Run `scripts/release.js` (migrations are idempotent; brings the schema to the current version).
5. Start services; check the API health endpoint, sign in, open a recent sale and a patient chart.
6. Run the revenue reconcile job (cron `health-revenue-reconcile`) so Main DB revenue matches Health invoices.

Point-in-time restore of only one database can leave cross-DB references (health revenue entries) out of step; the reconcile job repairs revenue entries, other references are ids only.
