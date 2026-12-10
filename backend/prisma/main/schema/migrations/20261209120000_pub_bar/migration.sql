-- Pub & bar platform: happy hour prices locked per line, kegs on tap, bar shelf counts.

-- Engine price rule on an order line (happy hour) with the regular price it replaced.
ALTER TABLE "core"."order_lines" ADD COLUMN IF NOT EXISTS "price_note" TEXT,
ADD COLUMN IF NOT EXISTS "regular_price_cents" BIGINT;

CREATE TABLE "food"."food_happy_hours" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "days" JSONB NOT NULL DEFAULT '[1,2,3,4,5]',
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'PERCENT',
    "value" DECIMAL(12,4) NOT NULL,
    "product_ids" JSONB NOT NULL DEFAULT '[]',
    "category_ids" JSONB NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "food_happy_hours_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "food_happy_hours_business_id_is_active_idx" ON "food"."food_happy_hours"("business_id", "is_active");

CREATE TABLE "food"."food_kegs" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "size_ml" DECIMAL(12,3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'TAPPED',
    "tapped_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tapped_by_id" UUID,
    "emptied_at" TIMESTAMPTZ(6),
    "emptied_by_id" UUID,
    "poured_ml" DECIMAL(12,3),
    "loss_ml" DECIMAL(12,3),
    "note" TEXT,
    CONSTRAINT "food_kegs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "food_kegs_business_id_product_id_status_idx" ON "food"."food_kegs"("business_id", "product_id", "status");

CREATE TABLE "food"."food_bar_counts" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "note" TEXT,
    "lines" JSONB NOT NULL DEFAULT '[]',
    "variance_ml" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "variance_cents" BIGINT NOT NULL DEFAULT 0,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "food_bar_counts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "food_bar_counts_business_id_created_at_idx" ON "food"."food_bar_counts"("business_id", "created_at");

-- ── Grants + Row-Level Security (same policy as 20261128140000_rls_and_grants) ──
GRANT SELECT, INSERT, UPDATE, DELETE ON food.food_happy_hours TO abacco_app;
-- Kegs are a stock record: tapped and emptied, never deleted by the app.
GRANT SELECT, INSERT, UPDATE ON food.food_kegs TO abacco_app;
REVOKE DELETE ON food.food_kegs FROM abacco_app;
-- Posted bar counts are stock records: insert + read only.
GRANT SELECT, INSERT ON food.food_bar_counts TO abacco_app;
REVOKE UPDATE, DELETE ON food.food_bar_counts FROM abacco_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['food_happy_hours', 'food_kegs', 'food_bar_counts']
  LOOP
    EXECUTE format('ALTER TABLE food.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE food.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON food.%I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON food.%I
      USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid
             OR current_setting('app.rls_bypass', true) = 'on')
      WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid
             OR current_setting('app.rls_bypass', true) = 'on')$p$, t);
  END LOOP;
END $$;

-- Happy-hour sales reporting
CREATE INDEX IF NOT EXISTS order_lines_price_note_idx ON core.order_lines (business_id, created_at) WHERE price_note IS NOT NULL;
