-- US tenders (data only, no schema change). Runs across all tenants, so the RLS bypass is set for this transaction.
SELECT set_config('app.rls_bypass', 'on', true);

-- 1) UPI is an Indian payment system: switch it off for businesses that do not trade in rupees (owners can switch it
--    back on in Settings → Payment methods).
UPDATE "core"."payment_methods_config" p SET "is_active" = false
FROM "core"."businesses" b
WHERE p."business_id" = b."id" AND p."method" = 'UPI' AND b."currency" <> 'INR';

-- 2) US grocery stores (Supermarket, Fruits & veggies) take EBT: add EBT SNAP and EBT cash where missing.
INSERT INTO "core"."payment_methods_config" ("id", "account_id", "business_id", "method", "label", "provider", "config", "sort_order", "is_active")
SELECT gen_random_uuid(), b."account_id", b."id", m.method, m.label, 'manual', '{}'::jsonb, 20 + m.sort, true
FROM "core"."businesses" b
CROSS JOIN (VALUES ('EBT_SNAP', 'EBT SNAP', 0), ('EBT_CASH', 'EBT cash', 1)) AS m(method, label, sort)
WHERE b."type" IN ('SUPERMARKET', 'FRUITS_VEGGIES') AND b."currency" = 'USD'
ON CONFLICT ("business_id", "method") DO NOTHING;
