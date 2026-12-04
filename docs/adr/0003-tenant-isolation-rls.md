# ADR 0003: Tenant isolation with application checks + PostgreSQL RLS
Status: accepted
**Decision**: shared schema with `account_id`/`business_id` on every tenant table; tenant resolved from auth on the server; every query runs in `withTenant()` which sets session variables used by FORCE RLS policies; the app connects as a NOBYPASSRLS role.
**Consequences**: a missing `where` clause cannot leak another tenant's rows; migrations need the owner role; background jobs must set tenant context explicitly.
