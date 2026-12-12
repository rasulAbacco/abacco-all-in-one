-- Hardware store platform: contractor (trade) accounts and quotes / estimates. Selling by length or weight needs no
-- schema change: quantities and stock are already DECIMAL (3 places).

CREATE TABLE IF NOT EXISTS "retail"."retail_trade_accounts" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "discount_percent" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "terms_days" INTEGER NOT NULL DEFAULT 30,
    "contact_name" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "retail_trade_accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_trade_accounts_business_id_customer_id_key" ON "retail"."retail_trade_accounts"("business_id", "customer_id");
CREATE INDEX IF NOT EXISTS "retail_trade_accounts_business_id_is_active_idx" ON "retail"."retail_trade_accounts"("business_id", "is_active");

CREATE TABLE IF NOT EXISTS "retail"."retail_quotes" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "customer_id" UUID,
    "customer_name" TEXT,
    "customer_phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "valid_until" DATE,
    "notes" TEXT,
    "lines" JSONB NOT NULL DEFAULT '[]',
    "trade_discount_percent" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "subtotal_cents" BIGINT NOT NULL DEFAULT 0,
    "discount_cents" BIGINT NOT NULL DEFAULT 0,
    "tax_cents" BIGINT NOT NULL DEFAULT 0,
    "total_cents" BIGINT NOT NULL DEFAULT 0,
    "tax_breakdown" JSONB NOT NULL DEFAULT '[]',
    "order_id" UUID,
    "converted_at" TIMESTAMPTZ(6),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "retail_quotes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_quotes_business_id_number_key" ON "retail"."retail_quotes"("business_id", "number");
CREATE INDEX IF NOT EXISTS "retail_quotes_business_id_status_idx" ON "retail"."retail_quotes"("business_id", "status");
CREATE INDEX IF NOT EXISTS "retail_quotes_business_id_customer_id_idx" ON "retail"."retail_quotes"("business_id", "customer_id");

-- ── Grants + Row-Level Security (same policy as 20261128140000_rls_and_grants) ──
-- Trade terms are switched off (is_active), never deleted; quotes are cancelled, never deleted.
GRANT SELECT, INSERT, UPDATE ON retail.retail_trade_accounts TO abacco_app;
REVOKE DELETE ON retail.retail_trade_accounts FROM abacco_app;
GRANT SELECT, INSERT, UPDATE ON retail.retail_quotes TO abacco_app;
REVOKE DELETE ON retail.retail_quotes FROM abacco_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['retail_trade_accounts', 'retail_quotes']
  LOOP
    EXECUTE format('ALTER TABLE retail.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE retail.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON retail.%I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON retail.%I
      USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid
             OR current_setting('app.rls_bypass', true) = 'on')
      WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid
             OR current_setting('app.rls_bypass', true) = 'on')$p$, t);
  END LOOP;
END $$;

-- Retail Pro sells the new hardware modules (Premium and the trial have every module).
UPDATE "platform"."plans" SET modules = array_append(modules, 'quotes') WHERE key = 'retail-pro' AND NOT ('quotes' = ANY(modules));
UPDATE "platform"."plans" SET modules = array_append(modules, 'tradeAccounts') WHERE key = 'retail-pro' AND NOT ('tradeAccounts' = ANY(modules));
