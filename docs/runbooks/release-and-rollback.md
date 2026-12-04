# Release and rollback

* Release: build images tagged with the git sha (`TAG=<sha> docker compose build`), run `scripts/release.js` (migrate main → migrate health → reference seed), then roll the API, worker, cron and web.
* Migrations are forward-only and must be backward compatible with the previous API version (add columns nullable, backfill, then enforce in a later release).
* Rollback: redeploy the previous image tag. Do not roll back migrations; if a migration is faulty, ship a corrective migration. If data was damaged, restore per `backup-and-restore.md`.
* CI (`.github/workflows/ci.yml`) runs backend, frontend, bridge tests and the browser E2E against the compose stack; do not release a red build.
