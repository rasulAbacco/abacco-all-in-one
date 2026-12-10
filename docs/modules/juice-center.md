# Juice center platform

Juice center runs on the **food engine** as a config-driven platform (`JUICE_CENTER` in `shared/config/businessTypes.js`, `posMode: 'counter'`). It reuses the Coffee shop's counter service (`counterService`: pay first, call names and numbers, pickup board, cup labels, "the usual", tip prompt, stamp card) and the shared food modules (menu with sizes and add-ons, recipes and costing, KDS, waste, production, food safety, settings), and adds a **juice service** (`juiceService: { produce, combos }`). Restaurant, Coffee shop and Pub & bar are unaffected: every juice route is guarded by `requireJuice(feature)` (`FEATURE_OFF` when the type has no `juiceService`).

## What it adds

| Area | Backend | Frontend |
| --- | --- | --- |
| Fresh produce by weight | Produce items are ingredients stocked in kg (or each) with `attributes.produce = { shelfLifeDays }`. `engines/food/juice/juice.service.js`: new item (optional opening stock), shelf life / par, fruit stock overview (on hand, value, par, used and wasted today, the juices each fruit goes into). Routes `/food/produce` | `/food/produce` Fruit stock: Fruit & veg table, Use first, Cold-pressed bottles; New produce item, shelf life / par |
| Use-by batches | Every delivery (`POST /food/produce/receive`, idempotent) is a stock batch with a use-by date: typed, or received date + shelf life (a past date is refused). Sales and waste use the first-expiring batch first (core `consumeBatches`) | Receive delivery (quantity, cost per unit, optional use-by per line); freshness badges (past use-by, use today, n days left) |
| Recipes by weight per size | Unchanged recipe engine: a Large Fresh Orange has its own recipe (0.900 kg oranges). New `saleComponents` rule: made-to-order items (menu items) come off as their recipe; stocked goods made in production runs (cold-pressed bottles, kind GOODS / INGREDIENT, tracked) come off as themselves, because their fruit came off when the run was made | Recipes & costing (shared) |
| Waste by reason | Food waste log gets a reason code (`kind`: SPOILED, EXPIRED, BRUISED, DROPPED, OVERMADE, QUALITY, OTHER) and the `batchId` it came from. `POST /food/produce/waste` (and `/food/waste` with `kind`). `POST /food/produce/write-off-expired` writes off every batch past its use-by (produce and bottles) as "Past use-by" at average cost | Log waste dialog (item, quantity, reason, from which delivery); Write off past use-by on the Use first tab |
| Combo deals | Config `comboDeals` (also Fast food meal deals). `engines/food/juice/combos.service.js`: a combo is a BUNDLE item at the deal price with `attributes.combo.slots`. Each pick is one required (or optional) modifier group ("Juice 1", "Juice 2"); each option is an item at a size with an optional upcharge. Items that come in sizes must name the size. Editing replaces the groups (old ones switched off). Routes `/food/combos` | `/food/combos`: combo cards (deal price, bought-separately range, saving), combo builder; on the till a combo opens like an item with options ("· choose") |
| Combo stock | Core: a modifier can name `ingredientVariantId` (combo choice at a size); bundle contents and modifier ingredients now go through the engine stock hook, so each pick takes its own recipe off stock (Large OJ → 0.9 kg oranges) | — |
| Cold-pressed runs | Existing production runs (`POST /food/production`): recipe fruit comes off now, bottles go in as a batch with a use-by | Cold-pressed bottles tab: runs left with use-by, Make a run, Log bottle waste |
| Juice report | `GET /food/produce/report?from&to`: per produce item received / used (sales + production) / wasted and waste %, waste by reason, sales by size, top items, combos (sold, sales, most picked, customer saving) | `/food/juice-reports` |

Shared rules: `engines/food/juice/juice.rules.js` (pure: use-by, days left, freshness, waste reasons, kg / g display, waste %, combo checks, saving and price range) is copied to `frontend/src/engines/food/modules/juice/utils/juice.rules.js` by `scripts/sync-shared.js` and checked by the parity test.

Permissions: `food.combo.manage` (combo deals), `food.produce.manage` (receive produce, write off expired). New role **Juice maker** (`JUICER`): cashier rights + juice screen (`food.kds.view`, `food.kds.update`), `food.waste.log`, `food.produce.manage`; it cannot set up combos or change shelf life (`catalog.product.manage`). Like Pub & bar, new roles only reach businesses created from now on.

Labels: "Juice bar settings", "Counter reports" (the shared counter report), "Juice / item".

Migration: `20261209150000_juice_center` (`core.modifiers.ingredient_variant_id`; `food.food_waste_logs.kind` and `batch_id` with an index). No new tables; existing grants and RLS apply.

## Demo
`JUICE_CENTER` demo: 17 produce items in kg with shelf lives, one delivery batch each (spinach past its use-by, strawberries due today, mango in 2 days); juices and smoothies with Regular / Large recipes in kg; boosters that take stock (chia, protein, ginger, honey); ginger shot and acai bowl; snacks; two cold-pressed bottles from production runs (one due tomorrow); combos "Juice + Acai Bowl", "Two Large Juices" (Green Detox +$1) and "Smoothie + Snack".

## Tests
- Backend `tests/e2e/juice-center.workflow.test.js` (7): produce set-up and idempotent receiving with use-by (past date refused), Large juice + booster with FEFO batches, combo validation / Juicer refused / sale with picks off stock by recipe / KDS / edit, waste by reason and expired write-off, cold-pressed run vs bottle sale, report, Juicer limits and Restaurant `FEATURE_OFF`.
- Frontend unit: juice rules (parity), forms (`juice.schema.test.js`), navigation for Juice center.
- Browser `frontend/e2e/juice-center.mjs` (11 steps): fruit stock and use-first, counter sale with a Large juice + protein and the two-juice combo, call number, juice screen ticket with the picks, oranges off by recipe, write-off, waste by reason, combo builder → on the till, juice reports, dark mode.

## Known limits / not built
- Yield tests (how many ml a kg of oranges gives) are not tracked; recipes state fruit weight per drink directly.
- Combos cannot hold the same item twice in one pick group; use two picks ("Juice 1", "Juice 2").
- The juice screen shows combo picks but no recipe card for combos (single juices show theirs).
- Not built: subscriptions / cleanse packs over several days, delivery-app menus, nutrition labels on cups, supplier price lists for produce.
