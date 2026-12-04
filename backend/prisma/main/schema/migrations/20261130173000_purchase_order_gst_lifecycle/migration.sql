-- Purchase orders: per-line GST, unit, and lifecycle timestamps (sent, closed, cancelled) with a status note.
-- Additive only: existing rows keep 0% GST and no timestamps.

-- AlterTable
ALTER TABLE "core"."po_lines" ADD COLUMN     "tax_cents" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "tax_rate" DECIMAL(7,4) NOT NULL DEFAULT 0,
ADD COLUMN     "unit" TEXT;

-- AlterTable
ALTER TABLE "core"."purchase_orders" ADD COLUMN     "cancelled_at" TIMESTAMPTZ(6),
ADD COLUMN     "closed_at" TIMESTAMPTZ(6),
ADD COLUMN     "reference" TEXT,
ADD COLUMN     "sent_at" TIMESTAMPTZ(6),
ADD COLUMN     "status_note" TEXT;
