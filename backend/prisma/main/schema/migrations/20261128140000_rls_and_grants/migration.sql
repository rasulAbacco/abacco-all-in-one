-- Row-Level Security + least-privilege grants for the application role.
-- The API connects as "abacco_app" (not owner, NOBYPASSRLS). Migrations run as the owner.
-- Tenant context: set_config('app.business_id', <uuid>, true) inside each request transaction.
-- Platform/system jobs: set_config('app.rls_bypass', 'on', true) inside their own transaction only.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'abacco_app') THEN
    CREATE ROLE abacco_app LOGIN NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA platform, core, food, retail, special TO abacco_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform, core, food, retail, special TO abacco_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA platform, core, food, retail, special TO abacco_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA platform, core, food, retail, special GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO abacco_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA platform, core, food, retail, special GRANT USAGE, SELECT ON SEQUENCES TO abacco_app;

-- Append-only tables: no UPDATE/DELETE for the app role.
REVOKE UPDATE, DELETE ON core.audit_logs, core.stock_movements, core.customer_ledger, core.change_log, platform.internal_audit_logs FROM abacco_app;
-- Financial records are never deleted (void / refund instead).
REVOKE DELETE ON core.orders, core.order_lines, core.payments, core.refunds, core.refund_lines, core.invoices, core.cash_sessions, core.cash_movements, core.expenses FROM abacco_app;

-- Enable RLS on every tenant table (has business_id) except identity tables read by auth/tenant resolution.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.table_schema, c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
    WHERE c.column_name = 'business_id'
      AND c.table_schema IN ('core', 'food', 'retail', 'special')
      AND c.table_name NOT IN ('user_business_access', 'roles', 'business_modules', 'business_settings', 'audit_logs')
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', r.table_schema, r.table_name);
    EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY', r.table_schema, r.table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I.%I', r.table_schema, r.table_name);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I.%I
      USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid
             OR current_setting('app.rls_bypass', true) = 'on')
      WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid
             OR current_setting('app.rls_bypass', true) = 'on')$p$, r.table_schema, r.table_name);
  END LOOP;
END $$;

-- Search helpers
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS products_name_trgm ON core.products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS customers_name_trgm ON core.customers USING gin (name gin_trgm_ops);
-- Partial index for open orders (POS / floor plan)
CREATE INDEX IF NOT EXISTS orders_open_idx ON core.orders (business_id, updated_at) WHERE status IN ('OPEN', 'HELD', 'SENT');
