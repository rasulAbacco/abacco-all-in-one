-- Health DB: least-privilege grants + RLS on every table (all carry business_id).
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'abacco_app') THEN
    CREATE ROLE abacco_app LOGIN NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA health TO abacco_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA health TO abacco_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA health GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO abacco_app;
-- PHI access log is append-only; clinical and financial health records are never deleted.
REVOKE UPDATE, DELETE ON health.phi_access_logs FROM abacco_app;
REVOKE DELETE ON health.patients, health.encounters, health.clinical_notes, health.clinical_records, health.health_invoices, health.health_invoice_lines, health.health_payments, health.consents FROM abacco_app;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.table_schema, c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
    WHERE c.column_name = 'business_id' AND c.table_schema = 'health'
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
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS patients_name_trgm ON health.patients USING gin ((first_name || ' ' || last_name) gin_trgm_ops);
