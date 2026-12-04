# Database design

Two PostgreSQL databases, two Prisma clients, two migration sets.

| DB | Prisma folder | Postgres schemas | Holds |
|---|---|---|---|
| Main | `backend/prisma/main/schema/*.prisma` | `platform`, `core`, `food`, `retail`, `special` | SaaS platform, identity, all non-PHI business data, `revenue_entries` summary rows from health |
| Health | `backend/prisma/health/schema/*.prisma` | `health` | Patients, appointments, encounters, notes, treatment plans, health invoices/payments, consents, `phi_access_logs` |

## Conventions
* UUID v7 primary keys (`@default(uuid(7)) @db.Uuid`).
* Common columns on tenant tables: `id, account_id, business_id, created_at, updated_at, created_by_id, updated_by_id, deleted_at, is_active, version` (version where optimistic locking is used).
* Money: `BigInt` cents; quantities `Decimal(12,3)`; rates `Decimal(7,4)`; `currency` char(3).
* Tables `snake_case` plural via `@@map`; engine prefixes `food_`, `retail_`, `hotel_`, `liquor_`.
* Soft delete via `deleted_at`. Orders, payments, refunds, invoices, cash movements, stock movements, audit logs and all health clinical/financial records are never deleted (void/credit/addendum instead).
* Indexes `(business_id, created_at)` on large tables; partial index for open orders; unique human numbers per business.
* Cross-DB links by ID only (`health.patients.business_id` refers to `core.businesses.id` without an FK).

## Row-Level Security
Migration `rls_policies` enables RLS on every table with a `business_id` column:

```sql
ALTER TABLE core.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.orders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON core.orders
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid
         OR current_setting('app.rls_bypass', true) = 'on')
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid
         OR current_setting('app.rls_bypass', true) = 'on');
```
The API connects as `abacco_app` (not owner, no BYPASSRLS). Migrations run as the owner role via `MIGRATION_MAIN_URL`.
`app.rls_bypass` is set only by platform-admin services and jobs inside their own transaction, never from request input.

## Domain map (Main DB)
* **platform**: platform_users, platform_roles, platform_sessions, accounts, plans, plan_entitlements, subscriptions, subscription_events, platform_invoices, coupons, announcements, support_tickets, support_messages, feature_flags, integration_providers, platform_settings, internal_audit_logs, stripe_events.
* **core / identity**: businesses, business_settings, business_modules, users, user_business_access, roles, refresh_tokens, mfa factors (on users), pin credentials, login_history, devices, device_pairings, override_requests.
* **core / catalog**: categories, units, products, product_variants, product_barcodes, modifier_groups, modifiers, product_modifier_groups, bundles, bundle_items, price_history, tax_rates, tax_groups, tax_group_rates, discounts (presets).
* **core / inventory & purchasing**: locations, stock_levels, stock_movements, batches, stock_counts, suppliers, purchase_orders, po_lines, goods_receipts, receipt_lines.
* **core / sales**: orders, order_lines, order_line_modifiers, order_discounts, payments, refunds, refund_lines, invoices, gift_cards (ledger), house_accounts (ledger), loyalty_ledger, payment_methods_config.
* **core / cash**: registers, cash_sessions, cash_movements.
* **core / customers & CRM**: customers, customer_notes, customer_feedback.
* **core / staff**: staff_profiles, time_entries, shifts, leave_requests.
* **core / finance**: expense_categories, expenses.
* **core / system**: outbox_events, change_log, idempotency_keys, number_sequences, audit_logs, files, notifications, revenue_entries, daily_sales_summary.
* **food**: food_floor_areas, food_tables, food_table_sessions, food_kitchen_stations, food_kds_tickets, food_kds_ticket_items, food_reservations, food_recipes, food_recipe_lines, food_waste_logs, food_tabs, food_delivery_channels.
* **retail**: retail_plu_codes, retail_scale_labels, retail_price_change_batches, retail_service_jobs, retail_trade_ins, retail_picking_orders, retail_produce_batches.
* **special**: hotel_room_types, hotel_rooms, hotel_reservations, hotel_folios, hotel_folio_lines, hotel_housekeeping_tasks, liquor_licences, liquor_customer_licences, liquor_routes, liquor_deliveries, liquor_excise_reports.

The authoritative definitions are the `.prisma` files; `docs/database/tables.md` is generated from them by `npm run docs:db`.
