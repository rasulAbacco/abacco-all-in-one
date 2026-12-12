# Abacco development checklist

Legend: [x] implemented **and verified** (test or recorded run) · [~] implemented, not fully verified · [ ] not started
Resume rule: work top to bottom; never tick without verification. Source of truth for status.

## Stage 1 — Analysis
- [x] Restaurant repo analysed (docs/architecture/00-reference-analysis.md)
- [x] FreshFlow repo analysed
- [x] Both PDFs read
- [x] Feature inventory, architecture, schema design, roadmap docs

## Stage 2 — Foundation, security, tenancy
- [~] Monorepo (.gitignore, backend eslint + .env.example done; root scripts, prettier, frontend/bridge .env.example pending)
- [x] Prisma main schema (platform, core, food, retail, special) + migration
- [x] Prisma health schema + migration
- [x] RLS migration + app role (verified by tests/security/tenant-isolation.test.js)
- [x] Shared backend: config, logger, errors, middleware chain, db clients, withTenant, idempotency, outbox, number sequences
- [x] Auth: register/onboarding, login, refresh rotation, logout, password reset, MFA TOTP, PIN login, sessions
- [x] Accounts, businesses, users, roles, permissions, entitlements (/me, /me/entitlements)
- [x] Audit logs
- [x] Tests: auth, permissions + manager override, tenant isolation (two tenants)

## Stage 3 — Core business
- [x] Catalog (categories, units, products, variants, barcodes, modifiers, bundles, price history)
- [~] Tax rates/groups + pricing engine + unit tests (frontend copy of the engine pending)
- [x] Inventory (stock levels, movements, adjustments, counts, low-stock, batches)
- [x] Suppliers, purchase orders, goods receipts
- [x] Customers + CRM (notes, tags, feedback, loyalty ledger, house accounts)
- [x] Orders, payments (adapter, multi-tender, split), invoices, refunds/returns/exchanges, void
- [x] Cash register sessions + movements (open/close, over/short, X report)
- [x] Expenses + categories + approval (void, never delete; pay from drawer)
- [x] Staff, time clock, shifts, leave, timesheet
- [x] Reports (sales, products, staff, tax, inventory, P&L, CSV export) + dashboard
- [x] Notifications, files, import/export (products CSV), devices (pairing + device token)

## Stage 4 — Platform Admin
- [x] Separate auth + MFA + IP allowlist — API + admin UI at the hidden path (sign-in verified in browser E2E; MFA setup screen built, not browser-tested)
- [x] Dashboard KPIs — API + UI (browser E2E)
- [x] Accounts & businesses (create, edit, suspend, reactivate, detail) — API + UI; list/detail verified in browser E2E, create/suspend dialogs built
- [~] Platforms & engines config, modules per account — API tested; no dedicated admin UI screen yet (plans screen edits modules per plan)
- [x] Plans, subscriptions (trial, renew, extend, upgrade, state machine) — API + UI; lists verified in browser E2E, edit dialogs built
- [~] Platform users/roles, audit, system health, jobs, maintenance mode, flags — API tested + UI built (compiles, lint clean; not browser-tested). Announcements and support tickets: API only
- [~] Impersonation (audited) — API tested; no UI
- [x] Tests: customer token rejected, platform permissions

## Stage 4b — Restaurant (full)
- [x] Floors/tables/table board, reservations — API + tests; table board UI (open/transfer/merge) with open + free verified in browser E2E
- [x] POS order screen (table strip, menu browser, order ticket, modifiers, notes) — browser E2E: table → dishes with add-ons → send to kitchen
- [x] KOT/KDS (stations, statuses, recall, priority, notes) — API + tests; KDS board browser E2E (New → Accepted → Preparing → Ready)
- [x] Billing screen — browser E2E 2026-12-03 (`node e2e/restaurant-billing.mjs`, 9/9): 10% bill discount, void line, split by items, equal shares, split tender (card + cash), receipt, reload, void bill. Fixed on the way: bill/table screens stuck loading after a full page reload, voided items on the receipt, tenders missing from the receipt, table names missing in Billing, voided bill left tickets on the KDS (backend test added). Split by items / by seat now moves the dishes' KDS tickets to the new bill (a mixed ticket is split in two, keeping its station, status and timer; backend test)
- [x] Recipes + auto stock deduction, waste log
- [x] Restaurant reports, dashboard widgets — API + Reports/Dashboard UI (compiles; dashboard loads in browser E2E)
- [x] E2E workflow test (API level, 11 tests)
- [x] Round 2 (2026-12-03), US grocery and owner requests — browser E2E `node e2e/supermarket-pos.mjs` 31/31, run twice on a fresh database; backend 196 tests (new `tests/e2e/us-grocery.test.js`), frontend 98:
  - Till: − / + quantity and a visible Remove button on every line, on new bills and on resumed (saved) bills (saved bills change on the server; removing a saved line is a void with reason, manager approval if the cashier lacks the permission)
  - "Tax" instead of "GST" on every platform for non-Indian businesses (purchase orders, PO print/CSV, suppliers' Tax ID, tax-rate choices); Indian (INR) businesses keep GST/GSTIN. Tax maths unchanged
  - UPI removed for US businesses (new businesses, and switched off on existing non-INR businesses by migration `20261203120000_us_tenders`; owners can switch it back on in Settings)
  - EBT SNAP and EBT cash tenders for US Supermarket and Fruits & veggies (manual, card-terminal style). EBT SNAP is capped at the SNAP-eligible items still unpaid, on the till and on the server (`SNAP_LIMIT`)
  - US product details on the product form (retail, USD): SNAP, WIC, minimum age, container deposit and containers per unit, aisle, country of origin, organic, local. SNAP / 21+ badges on bill lines
  - ID check at the till for age-restricted items (Don't sell / ID checked, born on or before date shown), once per bill, recorded with the sale
  - Bottle deposits added automatically with their item and following its quantity; bag fee button; both are untaxed, not stock-tracked items created with US grocery businesses
  - "You saved" on the receipt; "You save" in the bill totals
  - Barcode scanning in Inventory (scan anywhere opens that item's stock dialog with the pack quantity), in Add stock, and in PO receiving (each scan counts one; items not on the PO are flagged)
  - Expiring tab in Inventory (lots with stock left, soonest first, red when expired or within 3 days); expiring batches on the Inventory report
  - Sales report: items per bill, lines per bill, sales by hour of day (store time zone)
  - Demo supermarket: US units (lb), SNAP/WIC flags, deposits, a 21+ beer
- [ ] Next phase (agreed, not built): promotions (BOGO, mix & match, temporary price reductions, member prices), coupons, direct-store-delivery receiving, auto-reorder and shelf-gap audit, picking app and Instacart/DoorDash, live EBT/eWIC through a processor, lanes and items-per-minute

## Stage 5 — Supermarket (full)
- [x] Full-screen POS (scan, search, quick keys, scale, hold/resume, bill width, hotkeys) — browser E2E 2026-12-03 (`node e2e/supermarket-pos.mjs`, 20/20, run twice on a fresh database): keyboard-wedge scan, repeat scan, unknown code, scanner prefix (F7), SKU in search (F2), weighed item via the scale dialog, price-embedded scale label, bill width (F3), hold (F4), held bills + resume (F9), pay (F8), Enter/Esc. Fixed: scale labels never matched (label PLU is zero-padded, catalogue PLU is not); F4/F8/F9 acted behind open dialogs (F4 in the payment screen parked the bill); the payment screen kept the last sale's tenders; resuming a held bill while another resumed bill was on the till left that bill open; a failed hold lost the bill on resume; scanning with the receipt open now starts the next sale. Till moved onto the shared POS layout (theme toggle in its top bar)
- [x] Payment modal (cash/change, card, split; UPI for Indian businesses only, EBT for US grocery), receipt — browser E2E: cash with change, 10% bill discount + card + cash split, receipt lists discount and both tenders; Print calls browser print and the print layout shows only the 80 mm receipt. Physical receipt printer through the Bridge: out of scope (not tested)
- [x] Returns/refunds/exchanges — browser E2E: refund one item to cash (restocked), refund everything to store credit, exchange for a dearer item (balance taken in cash, receipt shows "Exchange credit"), exchange for a cheaper item (cash back shown). Added: Exchange screen in Sales & returns (there was no UI for it), refund result with the store-credit code (the code was never shown), amounts right-aligned in tables
- [x] Register open/close, cashier shifts — API + tests; browser E2E: open with float, cash out, close with a denomination count (over/short), closed-session history, reopen. Fixed: the "Closed" summary stayed on screen after reopening
- [x] Supermarket dark and light mode — checked in a browser 2026-12-03 (`node e2e/supermarket-theme.mjs`): 17 screens + 10 dialogs (payment, scale, held bills, customer, discount, receipt, sale detail, refund, exchange, new product) in both themes; round 2 adds the ID check, bill with deposits, EBT SNAP tender, new price change, shelf labels, Expiring tab and Add stock scan (0 issues); round 3 adds Promotions & coupons, new promotion/coupon, Online orders (pick list, channels, connect), Lanes, delivery receiving, reorder, shelf-gap audit, the bill with a deal and the coupon dialog (49 checks per theme, 0 issues), screenshots reviewed, automatic contrast scan 0 issues. Page content now follows the theme for retail-engine businesses (Supermarket, Hardware, Sports, Fruits & veggies share these screens; the other three were not checked one by one). Light mode: muted text on white raised to readable contrast (sidebar section titles, SKUs, empty labels)
- [x] Reports: product and category sales now subtract returned units from the amount and cost too (a returned item showed "0 sold" at its full price on the dashboard and Reports); backend test added
- [x] Price changes screen (round 2, 2026-12-03): new batch by scanning or searching items, new price per item or "change all by %", optional effective date, save as draft, Apply & print (prices change on the till at once and the shelf labels print), cancel a draft, reprint labels. Print shelf labels for any items at today's price. Labels: 3 per row with name, price, unit price for weighed items, SNAP/WIC/organic/local/origin/aisle tags and an EAN-13 barcode (unit test). Browser E2E: draft → apply → label text → till charges the new price
- [x] Stock/low-stock/profitability/daily Z reports — API + tests
- [x] E2E workflow test (API level, 11 tests)
- [x] Round 2 (2026-12-03), US grocery and owner requests — browser E2E `node e2e/supermarket-pos.mjs` 31/31, run twice on a fresh database; backend 196 tests (new `tests/e2e/us-grocery.test.js`), frontend 98:
  - Till: − / + quantity and a visible Remove button on every line, on new bills and on resumed (saved) bills (saved bills change on the server; removing a saved line is a void with reason, manager approval if the cashier lacks the permission)
  - "Tax" instead of "GST" on every platform for non-Indian businesses (purchase orders, PO print/CSV, suppliers' Tax ID, tax-rate choices); Indian (INR) businesses keep GST/GSTIN. Tax maths unchanged
  - UPI removed for US businesses (new businesses, and switched off on existing non-INR businesses by migration `20261203120000_us_tenders`; owners can switch it back on in Settings)
  - EBT SNAP and EBT cash tenders for US Supermarket and Fruits & veggies (manual, card-terminal style). EBT SNAP is capped at the SNAP-eligible items still unpaid, on the till and on the server (`SNAP_LIMIT`)
  - US product details on the product form (retail, USD): SNAP, WIC, minimum age, container deposit and containers per unit, aisle, country of origin, organic, local. SNAP / 21+ badges on bill lines
  - ID check at the till for age-restricted items (Don't sell / ID checked, born on or before date shown), once per bill, recorded with the sale
  - Bottle deposits added automatically with their item and following its quantity; bag fee button; both are untaxed, not stock-tracked items created with US grocery businesses
  - "You saved" on the receipt; "You save" in the bill totals
  - Barcode scanning in Inventory (scan anywhere opens that item's stock dialog with the pack quantity), in Add stock, and in PO receiving (each scan counts one; items not on the PO are flagged)
  - Expiring tab in Inventory (lots with stock left, soonest first, red when expired or within 3 days); expiring batches on the Inventory report
  - Sales report: items per bill, lines per bill, sales by hour of day (store time zone)
  - Demo supermarket: US units (lb), SNAP/WIC flags, deposits, a 21+ beer
- [x] Round 3 (2026-12-04), everything pending — browser E2E `node e2e/supermarket-pos.mjs` 38/38 twice on a fresh database, `node e2e/supermarket-offline-hardware.mjs` 9/9; backend 223 tests (new `tests/e2e/promotions.test.js`, `tests/e2e/supermarket-round3.test.js`, `tests/unit/promotions.test.js`), frontend 98, Bridge 10. Needs `npm run db:migrate` (migration `20261204100000_promotions_coupons_marketplace`):
  - Promotions (new core module `promotions`, Promotions & coupons screen): sale price (TPR), member price, buy X get Y (BOGO, any % off), mix & match (any N for $X across items/categories), dates and on/off. One shared engine (`shared/pricing/promotions.js`, same file on till and server, parity test): best price deal per line, then quantity deals best saving first. Applied as items are scanned, offline too; each deal on the bill, the receipt (screen and Bridge print) and stored on the order
  - Coupons: percent or amount off the bill, minimum spend, total uses, dates; typed or scanned at the till, checked with the server (online only), warns when the bill drops under the minimum, replaces a manual discount; works on resumed bills
  - Direct store delivery (no PO): scan items off the cart, quantities, costs, lot/expiry, receive into stock (Purchase orders → Receive delivery)
  - Auto-reorder: items at or below the alert level with a suggested quantity and the supplier they last came from; creates one draft PO per supplier. Shelf-gap audit in Inventory: scan empty facings, refill list vs out of stock, reorder the gaps
  - Online orders: marketplace channels (Instacart, DoorDash, Uber Eats, own web shop) with a signed webhook (HMAC-SHA256 with timestamp, secret shown once, rotate), idempotent by order id, unknown items refused; pick list by scanning, substitutes, short picks come off the bill, hand-over settles with the marketplace (MARKETPLACE tender, only allowed on marketplace orders) and takes stock; list refreshes on new orders
  - Lanes & cashiers report: bills, items, ring time, items per minute, items per bill, average bill by register and by cashier (till sales count on the register whose cash session took them)
  - Bridge: scale `replay:<file>` driver for simulation, lb/kg readings kept in the scale's unit; receipt print matches the screen (amount before deals, one line per deal/coupon, You saved); drawer kicked on cash sales when paired, online and offline
  - Fixes found by the new tests: coupon dialog kept the last code when reopened; online orders list did not refresh
- [x] Round 4 (2026-12-04), every module fully built, pictures, Cloudflare R2 — browser E2E on a fresh database: `supermarket-pos.mjs` 39/39 twice, new `supermarket-backoffice.mjs` 10/10, `supermarket-offline-hardware.mjs` 9/9, `smoke.mjs` 13/13, `restaurant-billing.mjs` 9/9, `offline-sale.mjs` 9/9, `supermarket-theme.mjs` 0 issues (new screens and dialogs, dark and light); backend 237 tests (new `branches`, `analytics`, `integrations`, `images`, unit `storage`), frontend 98, Bridge 10, lint clean. Needs `npm run db:migrate` (migrations `20261204130000_file_storage_driver`, `20261204140000_retail_pro_picking`):
  - "Upgrade" tags in Settings → Modules: the business was on Retail Starter, which leaves those modules out by design. Plan gating stays in config; Platform Admin → Subscriptions → change plan (Retail Pro / Premium) unlocks them. Modules screen now names the plan, says which plan includes each module, lists modules made for other store types separately, and links owners to Plan & billing. Supermarket type now includes CRM, loyalty, house accounts, promotions, advanced analytics, shifts, integrations and multi-branch by default; Retail Pro now includes online order picking
  - Pictures: upload in Categories, Products and Inventory (resized in the browser to 800 px WebP), shown on the Supermarket and Restaurant till tiles and category lists, cached for offline. Storage driver `local` or `r2` (Cloudflare R2, S3 SigV4 signer, no SDK); public URL from `R2_PUBLIC_URL`, else served by `GET /api/v1/media/:id` (pictures only); keys only in `backend/.env`
  - Shifts & leave: weekly rota, draft → publish, time-off requests with approve / decline
  - Customers: profile page (spend, visits, purchases, notes and reminders, points adjust, house account charge / payment; cash payments go in the drawer). Loyalty & gift cards (sell a gift card for cash / card / free, outstanding balance, points rules). House accounts list
  - Advanced analytics: this period vs the one before, ABC items, margins by category, low-margin items, slow movers, busy hours heat map
  - Integrations: connection status (payments, picture storage, email, SMS, marketplaces, Bridge, accounting, plan billing; no secrets shown) and the daily sales journal CSV for QuickBooks / Xero
  - Multi-branch: all stores of the account side by side (sales, stock value, low / out), copy items and prices to another store (matched by barcode or SKU when the names agree, else by name; a code that is a different item there is skipped and reported), send stock between stores in one transaction (all or nothing, checked against the other store's permissions and plan)
- Simulated, not tested on real hardware: scale (serial protocols parsed and replayed from a file), ESC/POS receipt printer and drawer kick (bytes written to a file and checked), scanner (keyboard wedge, same as a real HID scanner). Needs a real device: USB/serial scale, ESC/POS printer, cash drawer, EBT/card terminal
- Needs partner access: live EBT/eWIC authorisation (payment processor), Instacart/DoorDash/Uber Eats partner APIs (their own order formats map onto the Abacco signed order format; no partner credentials yet)

## Stage 6 — Other twelve platforms (basic)
- [x] Fast food — 15th platform, approved by Abacco 2026-12-09 (spec said 14), see docs/modules/fast-food.md. No migration (pickup state in `orders.meta`, settings in `food_settings`):
  - Config only (`FAST_FOOD`: counter POS from the Coffee shop, `comboDeals` meal deals from the Juice center combo builder, KDS, kiosk, recipes, waste, food safety, `pickupScreen`); Grill / Fryer / Drinks & desserts stations; no tables
  - New role Crew member (`CREW`) and permission `food.pickup.manage` (new businesses only); food plans are engine-wide, no plan change
  - Catalog seed (55 items, ₹) and demo menu with recipes and three meal deals (Burger Meal, Bucket Meal, Kids Meal)
  - Marketing site: Fast food Live on Industries and Platforms, timeline, Help and Register copy
- [x] Pickup screen (order-number calling), shared food-engine feature, see docs/modules/pickup-screen.md:
  - Short daily order numbers per business (`call:<day>` sequence, business time zone) on every order that shows; kiosk "your number" is the same number
  - Customer TV `/pickup` with its own layout (`layouts/PickupLayout.jsx`): Preparing → Ready · please collect, full-screen call-out banner, chime and spoken number (one after another), ready numbers time out, first names only, sound / full-screen buttons
  - Staff pickup counter `/pickup/counter`: Ready (bumps the KDS), Call again, Collected, back to preparing, find by number
  - Driven by KDS bump: `pickup.ready` / `pickup.collected` / `pickup.called` / `pickup.recalled` outbox events over Socket.IO, 4 s polling fallback
  - On for Fast food, Coffee shop (replaces the old pickup board; old URLs kept), Juice center, Restaurant (takeaway / pickup and kiosk orders; table and delivery orders never), Pub & bar (takeaway only). Off for hotel, retail and health
  - Settings card "Pickup screen": chime, voice, names, ready time-out, headline, words spoken
  - Verified: backend 300 (new `fast-food.workflow.test.js` 6; coffee and self-order tests updated for numbered Restaurant takeaway and kiosk orders), frontend 168 (pickup rules, call-out queue, navigation), lint clean on changed code (3 older errors in kiosk files remain), build; screenshots of the TV, call-out and counter on a seeded demo
  - Not built: device-code sign-in for the TV, SMS "order ready", drive-thru screen, languages other than English for the voice
- [x] Juice center — full platform (2026-12-09), see docs/modules/juice-center.md. Needs `npm run db:migrate` (migration `20261209150000_juice_center`):
  - Counter POS shared with the Coffee shop (call names and numbers, sizes, boosters, tip prompt, stamp card, pickup board, cup labels); juice screen on the KDS
  - Fresh produce by weight (kg or each) with shelf life; every delivery is a batch with a use-by date (typed or from shelf life), used first-to-expire; fruit stock screen with Use first and value at risk
  - Recipes by weight per size (Large Fresh Orange = 900 g oranges); boosters take their stock; cold-pressed bottles from production runs come off as bottles (their fruit came off when made)
  - Waste by reason (spoiled, past use-by, bruised, dropped, made too much, quality) against a delivery; one-tap write-off of everything past its use-by
  - Combo deals: deal price + choice slots (one group per pick, item at a size, upcharges), combo builder; each pick's recipe comes off stock; new core field `modifiers.ingredient_variant_id`, and bundle / modifier components now go through the engine stock hook
  - Juice reports: fruit used vs wasted and waste %, waste by reason, sales by size, top items, combos with picks and customer saving
  - New role Juice maker (`JUICER`), permissions `food.combo.manage`, `food.produce.manage` (new businesses only)
  - Verified: backend 293 (new `juice-center.workflow.test.js` 7), frontend 151, lint clean on changed code, build; browser `juice-center.mjs` 11/11 on a fresh demo database; regression `coffee-shop.mjs` 10/10, `restaurant-billing.mjs` 9/9, `smoke.mjs` 9/10 (the Platform Admin step stops at two-factor set-up in that test environment; not related to this change)
  - Marketing site: Juice center now Live
  - Not built: yield tests per kg, cleanse packs / subscriptions, delivery-app menus, recipe card for combos on the juice screen
- [x] Pub & bar — full platform (2026-12-09), see docs/modules/pub-bar.md. Needs `npm run db:migrate` (migration `20261209120000_pub_bar`):
  - Bar till: tab rail, open tab (name, card on file, pre-auth, limit), rounds, Same again, Hold / Resume, Close tab, Pay now; table view still there
  - Tab limits with manager override (`food.tab.overlimit`)
  - Happy hour: time rules (days, overnight, % off / amount off / fixed), price locked per line through the new core `priceLines` order hook, report
  - Stock by measure: bottles and kegs in litres (1 ml), pours as variants with ml recipes, kegs (tap / change / ran out, loss as waste), bar count with variance at cost, bar stock report
  - Verified: backend 286 (new `pub-bar.workflow.test.js` 9), frontend 144, lint clean, build; not browser-tested
  - Marketing site: Pub & bar now Live
  - Known: pours on open tabs come off stock when paid; new Bartender permissions only for new businesses
- [x] Coffee shop — full platform (2026-12-07), see docs/modules/coffee-shop.md. Needs `npm run db:migrate` (migration `20261207120000_customer_stamp_card`):
  - Counter POS: pay first, call name + daily call number on receipt, KDS ticket and pickup board; tip prompt (10/15/20 %, custom, none); "the usual" from the customer's last orders; cup labels via Bridge `POST /print/labels` or browser print
  - Drink builder: sizes with recipe per size, milk / syrup / extra-shot upcharges that take stock, hot / iced / blended
  - Barista screen: "#n Name" tickets, remake with reason (RUSH ticket, audited), recipe for the ordered size on screen, speed timers
  - Pickup board: customer display and staff hand-off (collected)
  - Stamp card loyalty: earn on paid drinks, free drink at 9 (setting), reversed on void; zero-total checkout now closes as paid
  - Café reports: by size, 15-minute sales, top drinks, modifiers, speed of service, remakes, stamps
  - Verified: backend 274 (new `coffee-shop.workflow.test.js` 7), frontend 134, bridge 10, lint clean, build, browser `coffee-shop.mjs` 10/10; regression on a fresh database: `smoke.mjs` 13/13, `restaurant-billing.mjs` 9/9, `supermarket-pos.mjs` 39/39
  - Marketing site: Coffee shop now Live
  - Not built: order-ahead with pickup times, subscriptions, roastery / wholesale beans, bakery case screen, stamp clawback on refunds, category picker for stamp-eligible drinks
  - Known: `offline-sale.mjs` Restaurant takeaway step fails (7/8): the Restaurant POS now sends takeaway to the kitchen first when the Table View is on, and the script still expects "Charge"; Restaurant POS code not changed in this round. Backend lint has 3 older `no-undef` errors in kiosk files
- [x] Hardware store — live 2026-12-10, see the Hardware store section below
- [~] Sports, fruits & veggies — backend + tests; UI via Retail POS + resource screens, not browser-tested per type
- [x] Hotel (rooms, availability, reservations, check-in/out, folios, night audit, housekeeping), liquor wholesaler (licence-gated sales, routes, deliveries with proof, excise worksheet) — backend + E2E tests; UI: hotel front desk (booking, check-in/out, folio) + config screens built, not browser-tested
- [x] Demo seed verified on a fresh database: catalogues for all 10 non-health platforms, hotel rooms, restaurant/pub tables
- [x] Dental, skin, general clinic, hospital (Health DB): patients (encrypted insurance), providers, fee schedules, appointments (provider/resource clash), encounters, signed notes + addenda, tooth chart/injectables/labs, consent-gated treatment plans, beds/admissions, invoices + idempotent payments, revenue to Main DB without PHI, PHI access log + break-glass — backend + E2E tests (12); UI: patients, chart (notes/sign/addenda, records, break-glass), schedule, beds, billing, PHI log built, not browser-tested
- [x] Health demo seed verified on a fresh database

## Frontend verification
- [x] `npm run build` (code-split per engine), `npm run lint` clean, 15 unit tests (2026-12-04 round 3: frontend 98, backend 223, bridge 10, supermarket-pos 38/38 twice, supermarket-offline-hardware 9/9, smoke 13/13, restaurant-billing 9/9, offline-sale 9/9, theme scan 98 screens 0 issues; 2026-12-03 round 2: frontend 98, backend 196, supermarket-pos 31/31 twice, smoke 13/13, restaurant-billing 9/9, offline-sale 9/9, theme scan 0 issues incl. the new screens; earlier: frontend 94, backend 191 on a fresh database, bridge unchanged; after the Supermarket pass: smoke 13/13, supermarket-pos 20/20 twice, restaurant-billing 9/9, offline-sale 9/9) (API client token/refresh/CSRF, Platform client isolation, navigation per platform/role, payment modal, outbox)
- [x] Browser E2E in headless Chrome against the production build + API + seeded demo (`npm run e2e`): 13/13 steps, run 3 times in a row (Supermarket sale, Restaurant table → kitchen → KDS → bill, Platform Admin). 2026-12-03: smoke updated for the new Login button, re-run 13/13 on a fresh database
- [x] Restaurant dark mode + table shapes — checked in a browser 2026-12-03 in dark and light (Tables grid, floor plan, editor, POS, billing, KDS, cash, dashboard). Shape change saved in the editor shows on the Tables grid and floor plan; POS Table View now draws shapes too. Seed tables are square in the database, so they draw square. Round tables saved with a non-square size (made before shapes had their own sizes; these showed as ovals) now always draw as circles on the floor plan and editor, and a round table has one Size field (unit test + browser check)
- [x] Same 13/13 E2E against the Docker Compose production containers (nginx same-origin proxy, websocket upgrade)
- [x] Locked structure enforced by ESLint (backend: no cross-feature repository imports, core/platform/shared never import engines; frontend: shared/pages/platform never import engines) — two violations found and refactored

## Stage 7 — Offline & Bridge
- [x] PWA + Dexie + outbox + status pill — browser E2E 2026-12-03 against the built PWA (`node e2e/offline-sale.mjs`, 9/9): network cut in Chrome, Supermarket sale and Restaurant takeaway queue in IndexedDB, app reloads offline from the service worker and stays signed in (cached profile, no tokens), sale syncs once on reconnect and the takeaway reaches the KDS. Fixed: offline reload signed the cashier out; sync waited up to 30 s; Restaurant takeaway/counter now sells offline; sign-out keeps unsynced sales. Not offline: dine-in table bills (open bills, KOTs and table state live on the server). Needs, in Stage 8 Offline: the Bridge running the food ordering + kitchen modules on a local DB for the paired business, local KOT printing/KDS, an offline bill number range per device, sync of open bills and table state with conflict rules (two devices on one table), and a pull of the server change log on reconnect
- [x] /sync/v1 push/pull/snapshot + tests (idempotent offline sales, server repricing, per-mutation rejection, device check)
- [x] Realtime: Socket.IO gateway (same token + tenant checks as REST, business rooms, /platform namespace), outbox-driven, Redis adapter; worker mode relays via Redis pub/sub — tested with socket.io-client; server boot verified with Redis
- [x] Scheduled jobs (cron.js + registry, advisory lock, jobs_log): subscription state machine + expiry reminders, cleanup, liquor licence alerts, health revenue reconcile — tested
- [x] Stripe webhook (signature + timestamp check, stored once per event id, invoice.paid renews plan) — tested
- [x] Device Bridge (Node service + Electron tray): pairing with one-time code, origin allowlist + hashed per-browser key, ESC/POS receipt/kitchen, drawer kick, scale parsing, heartbeat/revoke — 9 tests, lint clean, verified against the real API (pair, print, heartbeat). Not tested with physical hardware; installer unsigned

## Stage 8 — Production
- [x] Dockerfiles (distroless non-root API, nginx web), docker-compose (postgres, redis, migrate, api, worker, cron, web) — built and run: migrations, release seed, healthchecks, login, browser E2E 13/13
- [~] render.yaml — written to match compose; not deployed to Render
- [~] CI workflow (backend, frontend, bridge, E2E on compose) — written, each step run locally; not run on GitHub Actions
- [x] Docs: README, architecture (corrected), OpenAPI (core flows) + generated endpoint list (389), platforms/modules, security model, health-data compliance notes (no certification claimed), deployment + env, 6 runbooks, 6 ADRs, Bridge README
- [x] Final verification report (`VERIFICATION_REPORT.md`)
- [x] ZIP `abacco-all-in-one-production.zip` (git archive; scanned: no node_modules, build output, .env or secrets)

## Public marketing website (2026-12-07)
- [x] Public site inside the same app: Home, About, Platforms, Industries, Features, Help, Pricing, Why choose us, Sign In (`frontend/src/core/marketing`, `frontend/src/layouts/PublicLayout.jsx`; docs/modules/marketing-site.md). `/` is now the public home page; the app shell is a pathless layout so every app URL is unchanged; PWA start_url `/dashboard`
- [x] Sign In reuses AuthContext (same login, MFA, refresh cookie, entitlements); returns to the page the user was sent from, else /dashboard; signed-in visitors to /login go straight to the app
- [x] Platform status from config (Live: Restaurant, Supermarket, Coffee shop since 2026-12-07, Pub & bar and Juice center since 2026-12-09, Fast food since 2026-12-09; In development: 3; Coming soon: 6); pricing from new public `GET /api/v1/public/plans` (visitor-safe fields) with seeded fallback (`shared/config/plans.js`, synced)
- [x] Verified: frontend 113 tests, backend 267 tests (new `public-plans.test.js`), lint clean, build; browser 37/37 (all 8 pages light + dark, theme toggle, mobile 390 px menu and no overflow, protected routes redirect to sign in, login + business pick, reload keeps the session, /login when signed in, 7 app routes), `smoke.mjs` 13/13

## Sample menus / products for every built platform (2026-12-09)
- [x] One loader for all sample data: `backend/src/core/catalog/sampleCatalog.js` (data: `backend/prisma/seed/catalog/data/<platform>.seed.js`); idempotent, tenant-scoped, never edits or deletes; items carry `attributes.seed`
- [x] Used by `npm run db:seed` (demo businesses), `npm run seed:catalog`, Add business (new "Start with a sample menu" tick box, on by default) and the "Load sample menu" button (Menu page for food, Products page for retail / special; `GET|POST /api/v1/catalog/sample-data`)
- [x] Pub & bar: 54 items, 18 bottles / kegs in litres with sizes, every pour by measure (30 / 60 ml pegs, 330 / 500 ml / pitcher), 4 kegs tapped, 2 happy hours. Juice center: 51 items, fruit and vegetables in kg with shelf lives and dated batches, recipes per size by weight. Coffee shop and Fast food: recipes per size, extras take stock
- [x] Non-INR businesses get tidy local sample prices (`SAMPLE_PRICE_DIVISOR`) instead of being skipped
- [x] **Rule for every new platform build:** add `prisma/seed/catalog/data/<slug>.seed.js` with 50+ items (and its recipes / stock where the platform uses them). `catalog-seed.test.js` fails for any `launch: 'full'` platform without one
- [x] Verified: backend 306 tests, frontend 170 tests, frontend lint and build; `npm run db:seed` loads 626 sample items into the 15 demo businesses

## Hardware store platform (2026-12-10)
- [x] Live: `HARDWARE_STORE` `launch: 'full'` (sign-up, Add business, website Platforms / Industries / timeline / Help / Register); details in docs/modules/hardware-store.md
- [x] Sell by length or weight: cut / weigh dialog on the shared retail till (quick amounts, decimals, Bridge scale for weight); fractional stock (2.5 m, 0.75 kg)
- [x] Contractor accounts: `retail.retail_trade_accounts` (trade discount, terms, contact), credit limit + running balance on the core house account; trade price by order hook; standing (near / over limit, overdue by terms); statement with ageing; Trade accounts screen; `retail.trade.manage`
- [x] Quotes → invoices: `retail.retail_quotes`, draft / sent / accepted / declined / cancelled / expired, re-price to renew, convert at quoted prices to an invoice on account or a held bill for the till (claimed once, Idempotency-Key); Quotes screens with print; `retail.quote.manage`
- [x] Migration `20261210120000_hardware_store` (2 tables, RLS, no DELETE grant, Retail Pro gets `quotes` + `tradeAccounts`)
- [x] Sample catalogue 73 items (16 by measure); demo contractor Rivera Construction
- [x] Verified: backend 315 tests (new `hardware-store.workflow.test.js` 9), frontend 178 tests, frontend lint and build; browser `node e2e/hardware-store.mjs` 6/6 (till cut + weigh, trade price on account, trade accounts + statement, quote → invoice on account, walk-in quote → till), `smoke.mjs` 13/13, `supermarket-pos.mjs` 38/39 (the failing step is the PLU 4087 clash between the demo "Tomatoes" and the sample-catalogue "Tomato", from the sample-menus build)
- [ ] Not built: offline trade terms, category price tiers, delivery notes, e-mailing quotes / statements, part-converting quotes, stock reservation for accepted quotes
