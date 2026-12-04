# Users & roles (core)

Back-office screen at `/users` (`frontend/src/core/users`) backed by `backend/src/core/users`.
Everything is scoped to the active business (`X-Business-Id`) and its account; the server enforces every rule.

## Endpoints (`/api/v1/users`)

| Method | Path | Permission | What it does |
|---|---|---|---|
| GET | `/` | `users.user.view` or `users.user.manage` | Users of this business with role, `hasPin`, `accessActive`, `canSignIn`, `locked`, `mustChangePassword`, `lastLoginAt`. No hashes. |
| POST | `/` | `users.user.manage` | Add a user (name, email, phone, role, temporary password, optional POS PIN). Plan user limit applies. |
| PATCH | `/:id` | `users.user.manage` | Edit name, email, phone, role. `pin: "1234"` sets the POS PIN, `pin: null` removes it. |
| POST | `/:id/status` | `users.user.manage` | `{ isActive }`. Off: access for this business is turned off and all sessions end; if the user has no other active business they cannot sign in at all. On: counts against the plan's user limit. |
| POST | `/:id/reset-password` | `users.user.manage` | `{ password, mustChangePassword = true }`. Ends all sessions and clears any lockout. |
| POST | `/:id/unlock` | `users.user.manage` | Clears a lockout after too many failed sign-ins. |
| POST | `/:id/sign-out` | `users.user.manage` | Ends every session on every device (uses the auth module's public `logoutAll`). |
| POST | `/:id/access` | Super Admin | Give an existing user access to another business of the account. |

## Rules

* The Super Admin (owner) and the signed-in user cannot be changed from this screen (`OWNER_PROTECTED`, `SELF_MANAGE`).
* Below Super Admin level, a manager can only manage and assign roles below their own level (`ROLE_LEVEL`).
* Users of another account return 404.
* Every change writes an audit entry: `user.created`, `user.updated`, `user.activated`, `user.deactivated`,
  `user.password_reset`, `user.unlocked`, `user.signed_out`, `user.access_granted`. Passwords and PINs are never logged.

Tests: `backend/tests/integration/users-management.test.js`, `frontend/src/core/users/**/*.test.js`.
