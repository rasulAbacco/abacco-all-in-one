# Development roadmap (build order from the locked spec)

| Phase | Scope | Exit criteria |
|---|---|---|
| 1 Foundation | Monorepo, frontend/backend/bridge skeletons, lint, CI, env examples, Prisma main+health, migrations, logger, errors, config registries | `npm run build` (frontend) passes, backend boots, both DBs migrate |
| 2 Security & tenancy | Auth (Argon2id, JWT access + rotating refresh cookie, family revoke), MFA (TOTP + backup codes), PIN login, accounts, businesses, users, roles, permissions, tenant middleware, RLS, audit, idempotency | Auth, permission and two-tenant isolation tests green |
| 3 Core business | Catalog, inventory, purchasing, suppliers, customers, orders, pricing engine, payments (adapter + manual), invoices, refunds, cash register, tax, expenses, reports, dashboard | Billing/tax/inventory/payment tests green |
| 4 Platform Admin | Separate auth + MFA, dashboard, accounts/businesses, platforms & engines config, plans, subscriptions, modules, announcements, support, audit, health, jobs | Platform access tests green, customer token rejected |
| 5 Food engine | Restaurant (full), Pub & Bar, Coffee shop, Juice center, Fast food (15th platform, approved 2026-12-09); shared pickup screen | Restaurant order → KDS → bill → pay → invoice E2E |
| 6 Retail engine | Supermarket (full), Hardware store (live 2026-12-10: trade counter, contractor accounts, quotes), Sports, Fruits & veggies (basic) | Scan → pay → receipt → return E2E |
| 7 Special engine | Hotel, Liquor wholesaler (basic) | CRUD + billing tests |
| 8 Offline | PWA, Dexie, outbox, sync endpoints, Bridge, drivers | Offline sync tests (duplicates, conflicts) |
| 9 Healthcare | Health DB modules for 4 health platforms (basic), PHI logs | PHI separation test |
| 10 Production readiness | Docker, Render blueprint, runbooks, security scan, backups, final report, ZIP | Verification report |

Progress is tracked in `/CHECKLIST.md` (also copied to the project folder). Items are ticked only after they are implemented **and** verified by a test or a recorded manual run.
