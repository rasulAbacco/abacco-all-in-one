-- Round 3 (Supermarket): promotions, store coupons, delivery-marketplace channels.

-- Order lines keep the promotion saving; orders keep which promotions / coupon applied (receipt, reports).
ALTER TABLE "core"."order_lines" ADD COLUMN "promo_discount_cents" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "core"."orders" ADD COLUMN "coupon_code" TEXT,
ADD COLUMN "coupon_id" UUID,
ADD COLUMN "promotions" JSONB NOT NULL DEFAULT '[]';
CREATE INDEX "orders_business_id_coupon_id_idx" ON "core"."orders"("business_id", "coupon_id") WHERE "coupon_id" IS NOT NULL;

CREATE TABLE "core"."promotions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "product_ids" JSONB NOT NULL DEFAULT '[]',
    "category_ids" JSONB NOT NULL DEFAULT '[]',
    "buy_qty" INTEGER NOT NULL DEFAULT 1,
    "get_qty" INTEGER NOT NULL DEFAULT 0,
    "percent_off" DECIMAL(7,4),
    "price_cents" BIGINT,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "promotions_business_id_is_active_idx" ON "core"."promotions"("business_id", "is_active");

CREATE TABLE "core"."promo_coupons" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" DECIMAL(12,4) NOT NULL,
    "min_spend_cents" BIGINT NOT NULL DEFAULT 0,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "max_uses" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "promo_coupons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "promo_coupons_business_id_code_key" ON "core"."promo_coupons"("business_id", "code");

CREATE TABLE "retail"."retail_marketplace_channels" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "secret_enc" TEXT NOT NULL,
    "commission_rate" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID NOT NULL,
    "last_order_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "retail_marketplace_channels_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "retail_marketplace_channels_business_id_name_key" ON "retail"."retail_marketplace_channels"("business_id", "name");

-- ── Grants + Row-Level Security (same policy as 20261128140000_rls_and_grants) ──
GRANT SELECT, INSERT, UPDATE, DELETE ON "core"."promotions", "core"."promo_coupons", "retail"."retail_marketplace_channels" TO abacco_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['core.promotions', 'core.promo_coupons', 'retail.retail_marketplace_channels']
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %s', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %s
      USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid
             OR current_setting('app.rls_bypass', true) = 'on')
      WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid
             OR current_setting('app.rls_bypass', true) = 'on')$p$, t);
  END LOOP;
END $$;

-- The Retail Pro plan includes promotions (Premium and trial include every module).
UPDATE "platform"."plans" SET "modules" = array_append("modules", 'promotions')
WHERE "key" = 'retail-pro' AND NOT ('promotions' = ANY("modules"));

-- Managers run promotions and coupons (owners and admins already have every permission).
SELECT set_config('app.rls_bypass', 'on', true);
UPDATE "core"."roles" SET "permissions" = array_append("permissions", 'promotions.*')
WHERE "key" = 'MANAGER' AND NOT ('promotions.*' = ANY("permissions"));
