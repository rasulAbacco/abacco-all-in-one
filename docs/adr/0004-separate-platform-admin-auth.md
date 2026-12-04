# ADR 0004: Platform Admin is a separate identity system
Status: accepted
**Decision**: `PlatformAdmin` table, its own JWT secret and audience, cookie path, rate limits, mandatory MFA, optional IP allowlist, hidden path and separate frontend client. Tenant tokens are rejected by `/platform/api` and vice versa.
**Consequences**: no privilege escalation from a tenant session; support access goes through audited impersonation.
