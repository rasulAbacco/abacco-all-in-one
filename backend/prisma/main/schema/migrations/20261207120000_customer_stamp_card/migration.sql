-- Stamp card (counter service platforms such as Coffee shop): stamps toward the next free drink.
-- Movements are posted to core.customer_ledger with ledger = 'stamps' (append-only), like loyalty points.
ALTER TABLE "core"."customers" ADD COLUMN IF NOT EXISTS "stamp_count" INTEGER NOT NULL DEFAULT 0;
