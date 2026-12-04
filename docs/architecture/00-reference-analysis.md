# Stage 1 — Reference analysis and consolidated feature inventory

Sources analysed (read-only clones, 2026-11-28):

| Source | Size | Role |
|---|---|---|
| `rasulAbacco/restaurant` (client React 19 + Vite + Tailwind 4; server Express 5 + Prisma 6, 3,352-line schema, ~317 endpoints) | ~20k lines app code | Feature + UI/UX reference for **Restaurant** |
| `rasulAbacco/freshflow-pos` (client React + Vite + Tailwind 3 + Zustand; server Express + Prisma) | ~10k lines app code | Feature + UI/UX reference for **Supermarket** |
| `Abacco_All_In_Billing_Platform_Blueprint.pdf` (56 pp) | — | Product, compliance, platform feature lists, themes, plans, expiry rules |
| `Abacco_System_Architecture_Design.pdf` (32 pp) | — | Technical architecture (source of truth) |

Both repos are Indian-market demos (₹, GST CGST/SGST, UPI, Razorpay, Swiggy/Zomato). The PDFs target the US
(USD, state/county/city sales tax, card/cash). Abacco keeps **both**: currency, tax components and payment methods
are per-business configuration, so a GST business (CGST+SGST, UPI) and a US business (state+county sales tax, card)
run on the same code. Nothing from the references is dropped because of locale.

---

## 1. Restaurant reference — feature inventory

Legend: ✅ carried into Abacco Phase 1 · 🔶 carried as foundation (model + API, smaller UI) · ⏳ deferred (documented in known gaps)

### 1.1 Menu / catalog (`server/src/menu`, `client/src/menu`)
| Feature | Ref | Abacco |
|---|---|---|
| Categories with image, sort, active flag | ✅ | core/catalog `categories` |
| Sub-categories | ✅ | categories have `parentId` (tree) |
| Kitchen sections (route items to station) | ✅ | food `kitchen_stations`, product `stationId` |
| Kitchen branches (multiple kitchens per outlet) | ✅ | stations grouped; POS picks station when >1 |
| Menu items: price, food type VEG/NON_VEG/EGG, short code, status ACTIVE/INACTIVE/OUT_OF_STOCK, prep time | ✅ | core `products` + `attributes.foodType`, `shortCode`, `isAvailable` (86) |
| Variants (sizes) with own price | ✅ | `product_variants` |
| Add-ons (global list, per-item attach) | ✅ | `modifier_groups` + `modifiers` + `product_modifier_groups` |
| Combo meals with items | ✅ | `bundles` + `bundle_items` |
| Price history | ✅ | `price_history` written on price change |
| Availability toggle (86) from POS | ✅ | `PATCH /catalog/products/:id/availability` |
| Menu export / report | ✅ | import-export CSV + menu report |

### 1.2 POS / ordering (`client/src/pos`, `server/src/pos`)
| Feature | Abacco |
|---|---|
| Order types DINE_IN / TAKEAWAY / DELIVERY(online platform) | ✅ `orders.orderType` DINE_IN, TAKEAWAY, DELIVERY, PICKUP, COUNTER |
| Table strip with floor tabs at top of POS | ✅ `TableStrip` |
| Menu browser: category rail, search, **short-code entry**, food-type colour bar, 86 toggle, offline cache | ✅ `MenuBrowser` |
| Order ticket (right, 340/380 px): order-type tabs, customer lookup by mobile, cart lines ± qty, add-on edit, line notes, kitchen picker, "Place order & send to kitchen" | ✅ `OrderTicket` |
| Add items to an existing table order (second round, only new KOT printed) | ✅ `POST /food/orders/:id/items` creates a new KOT |
| Hold / resume orders (hold number) | ✅ `POST /orders/:id/hold`, `/resume` |
| Transfer table, merge tables | ✅ `/food/tables/transfer`, `/food/tables/merge` |
| KOT: create, print, move items / move KOT / move table, notes, search | ✅ KOT = `kds_tickets`; move items ✅; notes ✅ |
| Online platforms (Swiggy, Zomato…) and delivery partners | ✅ generic `delivery_channels` (manual mode, Integration Hub later) |
| Billing counters (cashier counters) | ✅ `registers` |
| Floating "View order" bar on phones | ✅ |
| Offline: orders queue, billing queue, KDS queue, broadcast between tabs | ✅ Dexie outbox (see Stage 7) |

### 1.3 Billing (`client/src/billing/Billings.jsx`, `server/src/pos/billing`)
| Feature | Abacco |
|---|---|
| Billable orders list (left), bill summary (right) | ✅ `/r/billing` screen |
| Void individual item from bill (re-price order) | ✅ with manager permission `orders.line.void` |
| Bill discount % or fixed with reason; discount presets; role max discount | ✅ |
| CGST/SGST split, service charge, packaging & delivery charge | ✅ generic tax components + service charge |
| Payment modes CASH / CARD / UPI / SPLIT (multi-tender lines) | ✅ multi-tender; methods configurable |
| Bill splits EQUAL / ITEM_WISE / CUSTOM | ✅ `POST /orders/:id/split` |
| Loyalty earn/redeem, vouchers at billing | 🔶 loyalty ledger + redeem; vouchers ⏳ |
| Due payments (credit/house account) with settlement | ✅ `house_accounts` ledger (`/customers/:id/dues`) |
| Merge orders into one bill | ✅ |
| Invoice view, print, send | ✅ `invoices`, printable receipt, email send via notifications |
| Bill history with filters | ✅ |
| Bill codes (quick lookup) | ✅ invoice/order number search |

### 1.4 Kitchen / KDS (`client/src/pos/Kitchen`, `server/src/kds`)
| Feature | Abacco |
|---|---|
| KDS board with status NEW → ACCEPTED → PREPARING → READY → SERVED, recall, cancel | ✅ |
| Priority (NORMAL, VIP, EXPRESS…), bulk status, per-ticket notes | ✅ |
| Colour timers (age), filter per kitchen/station, optimistic updates | ✅ |
| KDS dashboard & reports (prep times) | ✅ kitchen performance report |
| Kitchen notes page | ✅ ticket notes |

### 1.5 Tables & reservations
Floors, tables (capacity, shape, status FREE/OCCUPIED/RESERVED/CLEANING), waiter assignment, table board with running
totals and timers, reservations (BOOKED → SEATED/CANCELLED/NO_SHOW/COMPLETED) with seat action. ✅ all.

### 1.6 Inventory (`server/src/inventory/*`)
Ingredients (= stock-tracked products of kind INGREDIENT), ingredient categories, units with conversion, suppliers with
history, purchase orders (DRAFT → ORDERED → RECEIVED/CANCELLED), purchase entries (GRN), inventory stock dashboard,
stock movements (PURCHASE, SALE_CONSUMPTION, WASTAGE, ADJUSTMENT, RETURN, TRANSFER), adjustments, wastage, expiry
batches (FIFO), recipes per menu item, auto consumption on sale, alerts (LOW_STOCK, OUT_OF_STOCK, EXPIRING_SOON,
EXPIRED). ✅ all, in core/inventory + core/purchasing + food/recipes. Valuation method AVERAGE_COST ✅, FIFO batches 🔶.

### 1.7 Customers / CRM
Customers, tags, notes, communications log, feedback/complaints, reminders, timeline/history, order history,
lookup by mobile on POS, loyalty transactions + campaigns, vouchers. ✅ customers/notes/tags/feedback/loyalty ledger;
🔶 campaigns, reminders; ⏳ automated vouchers.

### 1.8 Staff
Employees, user accounts per employee, roles (OWNER, ADMIN, MANAGER, CASHIER, CHEF, KITCHEN, WAITER, STORE_KEEPER),
attendance (check-in/out, breaks, close day), shifts + assignments, leaves (approve/reject), payroll, incentives,
performance, activity logs. ✅ staff, roles, time clock, shifts, leaves; 🔶 payroll export, incentives; activity = audit log.

### 1.9 Finance
Expenses with categories, approvals (manager/finance), recurring expenses, attachments, import/export, petty cash,
cash drawer sessions (open, withdraw, top-up, close) and transactions, utility bills, asset purchases, P&L dashboard
(revenue, COGS, category/item profit, food cost, discounts, refunds, tax, payment revenue, wastage), counter summary.
✅ expenses, approvals, cash sessions & movements, P&L, counter summary; 🔶 recurring expenses, petty cash = cash
movements; ⏳ utility/asset sub-ledgers (use expense categories).

### 1.10 Reports & dashboard
Sales summary, trend, order-type breakdown, category performance, payment distribution, top sellers, expense breakdown,
employee performance, customer analytics, inventory alerts, kitchen performance, transactions, counter summary,
assignee-wise, settlement, CSV/Excel export. ✅ (core/reports with `reportKey` registry).

### 1.11 Settings
Restaurant profile, branches, order-status labels, counters, printer profiles & printer settings (KOT vs bill
routing), tax & billing, payment gateway, QR ordering, kiosk, appearance (theme), notifications, loyalty, CRM,
users & roles (permission matrix), subscription, backup/restore, system. ✅ profile, branches(=businesses), counters,
printers (Bridge), tax, payment methods, theme, users & roles, subscription; 🔶 QR/kiosk/notifications; ⏳ in-app
backup/restore (handled by DB runbook).

### 1.12 Kiosk & public
Self-order kiosk (menu → cart → pay → success) with Razorpay/UPI QR. 🔶 kept as Food module `kiosk` (opt) — routes
exist and reuse order API; card payment via payment adapter (manual mode).

### 1.13 Platform admin (restaurant ref)
Login, dashboard, restaurants list/detail/usage/export, suspend/reactivate, toggle user, renewals (renew, extend,
set expiry, remind), messages/conversations with tenants, follow-ups, webhook log, error log, health snapshots,
usage daily, settings, audit. ✅ merged into Abacco Platform Admin.

---

## 2. Supermarket reference (FreshFlow) — feature inventory

### 2.1 Register (POS) — `PosPage.jsx` and `components/pos/*`
| Feature | Abacco |
|---|---|
| Full-screen till, thin top bar, nav hidden (menu button opens drawer) | ✅ POS layout |
| Product grid with responsive column counts per bill width | ✅ |
| Bill panel width **hidden / compact (300px) / wide (420px)**, saved per device (F3) | ✅ |
| Category rail with parent/child categories and icons | ✅ |
| Collapsible search (F2); Enter adds exact code/barcode match or the single result | ✅ |
| Barcode **keyboard-wedge** listener on window (ignores focused fields), prefix/suffix stripping, GS1 check digit, UPC-A ⇄ EAN-13 equivalence | ✅ `shared/utils/barcode.js` + `useBarcodeScanner` |
| Beep on add, low beep on miss | ✅ |
| Quick keys (up to 12 products flagged `isQuickKey`) | ✅ |
| Product card: image, % badge, in-cart count, code chip, price/unit, stock warnings | ✅ |
| Sold-by-weight products → **Scale modal** (manual weight or Web Serial scale, stable reading parse) | ✅ (+ Bridge scale driver) |
| Line markdown (product discount %), bill discount % or flat with reason, cashier max discount % | ✅ (manager override above limit) |
| Hold bill (F4), held bills list (F9), resume | ✅ (`orders.status = HELD`) |
| Payment modal (F8): cash tendered + change, UPI QR (VPA), card | ✅ configurable methods + split tender |
| Receipt modal: print (ESC/POS over Web Serial), WhatsApp share | ✅ print via browser/Bridge; share link |
| Scanner setup modal (F7) | ✅ |
| Offline: bills stored in IndexedDB outbox with `clientId`, idempotent sync, Sync Center (retry/discard) | ✅ |
| Integer paise pricing engine shared by client and server (largest-remainder bill-discount allocation) | ✅ `shared/pricing` used by both sides, extended for tax components & inclusive pricing |
| Void bill with reason (admin) | ✅ + refunds/returns/exchanges (new, required by brief) |

### 2.2 Back office
Daily business report (KPIs, trend, split bar by payment, category density chart), product performance, transaction
ledger with voids, inventory (stock adjust modal, stock ledger), categories manager (tree, icons, keep-if-used),
products (code, barcode, unit, sold-by-weight, low-stock threshold, quick key, image), team (seats), settings
(store profile, GSTIN, UPI VPA, tax rate, max cashier discount, receipt footer), billing (plans, Razorpay),
notifications and platform messages, subscription banner (trial/expired: selling continues, catalog edits pause).
✅ all.

### 2.3 Not present in FreshFlow but required by the brief (built new)
Suppliers, purchase orders, goods receipts, returns/refunds, exchanges, product variants, SKU management, cash register
open/close with balances, cashier shifts, stock reports, low-stock alerts, profitability reports, manager role.

### 2.4 Platform admin (FreshFlow)
Dashboard, stores list/detail/users/activity/notes, plans, payments, webhooks, health, audit, follow-ups, inbox,
messages (broadcast), team, settings, global search, password reset. ✅ merged.

---

## 3. POS screens and workflows (to preserve)

### Restaurant (green accent `#3FA34D`, mono headings, rounded-2xl cards)
1. **Order screen** `/pos` — header "POS · New Order" + counter picker; for Dine-in a table strip; grid
   `[menu | ticket 340px (lg) / 380px (xl)]`; phones stack with floating "View order" bar.
2. Pick table → add items (tap or short code) → add-ons dialog for items with modifier groups → notes →
   **Place order & send to kitchen** → KOT print modal (only new KOTs on a second round).
3. **Kitchen display** — columns by status with timers; tap to advance; recall; priority; notes.
4. **Tables view** — floors, table cards with status colour, guests, running total, timer, actions (view, bill, transfer, merge).
5. **Billing** — open bills left; right: items (void line), discount, tax split, service charge, payment mode (cash/card/UPI/split lines), complete → invoice → print.
6. Takeaway: pay first at billing, KOT printed after payment.

### Supermarket (orange accent `#FF7B29`, warm surfaces `#FBF8F4`, tabular numerals)
1. Scan / type code / tap product → line added with beep (weight items open Scale modal).
2. Adjust qty (±, type), remove, line discount; bill discount with reason (limit by role).
3. F4 hold, F9 resume; F8 pay → tender (cash with change, UPI QR, card, split) → receipt (print / share).
4. Returns: find invoice → select lines/qty → refund to method → stock back (new).

Keyboard map (kept): F2 search, F3 toggle bill, F4 hold, F7 scanner setup, F8 pay, F9 held bills, Esc close.

---

## 4. Reusable functionality (one implementation in Core)

| Concern | Restaurant ref | FreshFlow ref | Abacco Core module |
|---|---|---|---|
| Products/menu items | MenuItem | Product | `core/catalog` (kind: GOODS, MENU_ITEM, SERVICE, INGREDIENT) |
| Categories | Category + SubCategory | Category tree | `core/catalog` categories (tree) |
| Stock | InventoryStock (ingredients) | Product.stock | `core/inventory` stock_levels + stock_movements |
| Sale | Order + Payment + Invoice | Transaction | `core/orders` + `core/payments` + `core/invoices` |
| Pricing/tax math | ad-hoc decimals | integer paise engine | `shared/pricing` (integer cents, tax components, inclusive/exclusive) |
| Cash | CashDrawerSession | — | `core/cash-register` |
| Customers | Customer + CRM | phone on bill | `core/customers` + `core/crm` |
| Staff/roles | Employee, RoleName enum | Role enum | `core/users`, `core/roles-permissions`, `core/staff` |
| Platform admin | PlatformAdmin… | PlatformAdmin… | `platform/*` (separate auth) |
| Subscriptions | PlatformPlan | Plan/Subscription | `platform/plans`, `platform/subscriptions`, entitlements |
| Offline queue | IndexedDB queues | IndexedDB outbox + clientId | `frontend/src/offline` + `/sync/v1` |
| Printing | browser print, printer profiles | ESC/POS builder | `shared/utils/escpos.js` + Bridge drivers |

## 5. Gaps / choices recorded
* Folder naming follows the **locked spec**: `frontend/src/platform` (not `platform-admin/`), `fruits-veggies`
  (not `fruits-vegetables`), `backend/src/platform`. The deliverable root folder is `abacco-all-in-one/` as the brief asks; it is the `abacco/` monorepo of the spec.
* Modules flagged earlier as frontend-only (food-safety, picking, price-labels, service-jobs, trade-ins, lab-results,
  consent, health-compliance, excise-reports) get backend folders in their engine with routes/service/repository.
