-- Juice center platform: combo choices at a set size, and waste logged by reason against a produce batch.

-- A modifier that stands for another menu item (combo choice "Green Detox, Regular") names the size (variant)
-- whose recipe comes off stock. Null for plain add-ons (oat milk, chia seeds).
ALTER TABLE "core"."modifiers" ADD COLUMN IF NOT EXISTS "ingredient_variant_id" UUID;

-- Waste reason code (SPOILED, EXPIRED, BRUISED, DROPPED, OVERMADE, QUALITY, OTHER) and the stock batch written off.
ALTER TABLE "food"."food_waste_logs" ADD COLUMN IF NOT EXISTS "kind" TEXT,
ADD COLUMN IF NOT EXISTS "batch_id" UUID;
CREATE INDEX IF NOT EXISTS "food_waste_logs_business_id_kind_idx" ON "food"."food_waste_logs"("business_id", "kind");
