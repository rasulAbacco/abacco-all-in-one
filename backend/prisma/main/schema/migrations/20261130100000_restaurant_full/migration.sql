-- Restaurant platform: floor plan geometry, courses/seats on KDS, comps, tip adjustments, waitlist,
-- KDS routing, daypart menus, limited quantities (86), food settings, tip pool distributions.
-- AlterTable
ALTER TABLE "core"."order_lines" ADD COLUMN     "comp_reason" TEXT,
ADD COLUMN     "comped_by_id" UUID;

-- AlterTable
ALTER TABLE "core"."payments" ADD COLUMN     "tip_adjusted_at" TIMESTAMPTZ(6),
ADD COLUMN     "tip_adjusted_by_id" UUID;

-- AlterTable
ALTER TABLE "food"."food_kds_ticket_items" ADD COLUMN     "course" INTEGER,
ADD COLUMN     "seat" INTEGER;

-- AlterTable
ALTER TABLE "food"."food_kds_tickets" ADD COLUMN     "course" INTEGER;

-- AlterTable
ALTER TABLE "food"."food_reservations" ADD COLUMN     "deposit_ref" TEXT,
ADD COLUMN     "deposit_status" TEXT NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE "food"."food_tables" ADD COLUMN     "height" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "rotation" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "width" INTEGER NOT NULL DEFAULT 100;

-- CreateTable
CREATE TABLE "food"."food_waitlist" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "guest_name" TEXT NOT NULL,
    "phone" TEXT,
    "party_size" INTEGER NOT NULL,
    "quoted_minutes" INTEGER NOT NULL DEFAULT 15,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "table_id" UUID,
    "order_id" UUID,
    "notes" TEXT,
    "notified_at" TIMESTAMPTZ(6),
    "seated_at" TIMESTAMPTZ(6),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "food_waitlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food"."food_station_routes" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_station_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food"."food_menus" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,
    "days" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[],
    "category_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "food_menus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food"."food_item_limits" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "remaining" DECIMAL(12,3) NOT NULL,
    "daily_qty" DECIMAL(12,3),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "food_item_limits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food"."food_settings" (
    "business_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "food_settings_pkey" PRIMARY KEY ("business_id")
);

-- CreateTable
CREATE TABLE "food"."food_tip_distributions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "period_from" TIMESTAMPTZ(6) NOT NULL,
    "period_to" TIMESTAMPTZ(6) NOT NULL,
    "basis" TEXT NOT NULL,
    "pool_percent" DECIMAL(7,4) NOT NULL,
    "total_tips_cents" BIGINT NOT NULL,
    "pooled_cents" BIGINT NOT NULL,
    "note" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_tip_distributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food"."food_tip_distribution_lines" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "distribution_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "staff_name" TEXT NOT NULL,
    "position" TEXT,
    "hours" DECIMAL(10,2) NOT NULL,
    "direct_tips_cents" BIGINT NOT NULL DEFAULT 0,
    "share_cents" BIGINT NOT NULL,

    CONSTRAINT "food_tip_distribution_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "food_waitlist_business_id_status_created_at_idx" ON "food"."food_waitlist"("business_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "food_station_routes_business_id_category_id_key" ON "food"."food_station_routes"("business_id", "category_id");

-- CreateIndex
CREATE UNIQUE INDEX "food_menus_business_id_name_key" ON "food"."food_menus"("business_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "food_item_limits_business_id_product_id_key" ON "food"."food_item_limits"("business_id", "product_id");

-- CreateIndex
CREATE INDEX "food_tip_distributions_business_id_period_from_idx" ON "food"."food_tip_distributions"("business_id", "period_from");

-- CreateIndex
CREATE UNIQUE INDEX "food_tip_distributions_business_id_number_key" ON "food"."food_tip_distributions"("business_id", "number");

-- CreateIndex
CREATE INDEX "food_tip_distribution_lines_distribution_id_idx" ON "food"."food_tip_distribution_lines"("distribution_id");

-- AddForeignKey
ALTER TABLE "food"."food_tip_distribution_lines" ADD CONSTRAINT "food_tip_distribution_lines_distribution_id_fkey" FOREIGN KEY ("distribution_id") REFERENCES "food"."food_tip_distributions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ── Grants + Row-Level Security for the new tenant tables (same policy as 20261128140000_rls_and_grants) ──
GRANT SELECT, INSERT, UPDATE, DELETE ON food.food_waitlist, food.food_station_routes, food.food_menus, food.food_item_limits, food.food_settings TO abacco_app;
-- Tip payouts are payroll records: insert + read only (never edited or deleted by the app).
GRANT SELECT, INSERT ON food.food_tip_distributions, food.food_tip_distribution_lines TO abacco_app;
REVOKE UPDATE, DELETE ON food.food_tip_distributions, food.food_tip_distribution_lines FROM abacco_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['food_waitlist', 'food_station_routes', 'food_menus', 'food_item_limits', 'food_settings', 'food_tip_distributions', 'food_tip_distribution_lines']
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

-- Kitchen-time and comp reporting
CREATE INDEX IF NOT EXISTS food_kds_tickets_ready_idx ON food.food_kds_tickets (business_id, ready_at) WHERE ready_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS order_lines_comp_idx ON core.order_lines (business_id, created_at) WHERE comp_reason IS NOT NULL;
