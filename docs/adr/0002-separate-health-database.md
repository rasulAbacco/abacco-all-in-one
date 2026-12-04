# ADR 0002: Separate Health database for PHI
Status: accepted
**Context**: PHI needs stricter access, auditing, backup handling and vendor agreements than retail data.
**Decision**: a second PostgreSQL database (own Prisma client) holds all PHI; the Main DB only receives amounts and opaque ids (`RevenueEntry`). Cross-DB consistency uses a reconcile job, not distributed transactions.
**Consequences**: health can be hosted/backed up separately and disabled (`HEALTH_ENABLED=false`); reports joining PHI and retail data are not possible by design.
