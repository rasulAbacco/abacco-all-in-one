# Secret and key rotation

| Secret | How to rotate | Effect |
|---|---|---|
| `JWT_SECRET` | Replace, restart API | All tenant access tokens invalid (users refresh transparently; refresh tokens are DB-backed) |
| `JWT_REFRESH_SECRET` | Replace, restart | Users must sign in again |
| `PLATFORM_JWT_SECRET` | Replace, restart | Platform Admins sign in again |
| `ENCRYPTION_KEYS` | Prepend a new key: `v2:<new>,v1:<old>`; restart. New writes use v2, old values still decrypt. Re-encrypt old rows (re-save MFA/integration settings) before removing v1. | None if v1 is kept until re-encryption is done |
| Database passwords | `ALTER ROLE ... PASSWORD`, update URLs, restart | Brief reconnect |
| `STRIPE_*`, `SMTP_*` | Roll in the provider dashboard, update env, restart | — |
| Device Bridge | Settings → Devices → Revoke, then pair again | The Bridge unpairs at its next heartbeat |
| Platform Admin account | Platform → Admins → disable; reset MFA | Sessions revoked |

After a suspected leak: rotate, then check the Platform audit → Security events for refresh-token reuse, lockouts and impersonation.
