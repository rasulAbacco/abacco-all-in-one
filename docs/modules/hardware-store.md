# Hardware store platform

Hardware store runs on the **retail engine** (Live since 2026-12-10). It reuses the Supermarket build for the till
(barcode scanning, held bills, returns and exchanges, stock, promotions) and adds a **trade counter**: items sold by
length or weight, contractor accounts, and quotes that turn into invoices.

Config: `HARDWARE_STORE` in `shared/config/businessTypes.js` (`launch: 'full'`, `posMode: 'retail'`), modules
`…, inventory, purchasing, barcode, scale, returns, crm, houseAccounts, tradeAccounts, quotes, serviceJobs, promotions`.
New modules `quotes` and `tradeAccounts` (retail engine) are in Retail Pro (migration adds them to existing databases),
Retail Premium and the trial.

## Selling by length or weight
- No schema change: order quantities and stock are already `DECIMAL(…, 3)`. A product with `soldByWeight` and unit
  `m` (or `ft`, `cm`) is cut to length; unit `kg` / `g` / `lb` is weighed. Whole-unit items still refuse fractions (`QTY_NOT_WHOLE`).
- Till (`engines/retail/RetailPos.jsx`, shared by every retail platform): tapping or scanning such an item opens
  **Cut …** (length) or **Weigh …** (weight) with quick amounts (`MEASURE_PRESETS`) and a typed amount (2.5 m, 0.75 kg).
  Weighed items can still read a paired scale through the Bridge. The line shows `2.5 m × ₹45.00/m`.

## Contractor (trade) accounts
- Table `retail.retail_trade_accounts` (one per customer): trade discount % off list (max 50), payment terms in days,
  contact, notes, active flag. The running balance and credit limit stay on the customer (core house account), so the
  existing **House account** tender, credit-limit check (`CREDIT_LIMIT`) and payment posting are reused.
- Trade price: order hook `priceLines` (`trade/trade.hooks.js`) lowers new lines at list price for a customer on trade
  terms and sets `priceNote` "Trade price (10% off)" + `regularPriceCents`. Manager price overrides are left alone.
  The till shows the same price (shared `trade.rules.js`), a "Trade −10%" chip, and what they owe / credit left.
- Standing: owes, credit left, near / over limit, **overdue** when the oldest unpaid charge (payments settle oldest
  first) is older than the terms. Statement with balance brought forward, running balance, invoice numbers and ageing
  (current, 1–30, 31–60, 61–90, 90+ days past due), printable.
- Screen **Trade accounts** (`/retail/trade-accounts`): list, new contractor, terms, statement, take payment, new quote.
- Permissions: viewing standing = `customers.customer.view`; opening / changing terms = new `retail.trade.manage`
  (owners, admins, managers).

## Quotes / estimates
- Table `retail.retail_quotes`: number `QT-…`, customer or walk-in name / phone, status, valid until (15 days by default),
  notes, priced line snapshot (trade price applied), totals and tax breakdown. Never deleted (cancelled instead).
- Flow: draft → sent → accepted (or declined / cancelled). An open quote past its date reads **expired**; editing it
  ("Update prices") prices it again at today's prices and renews the date.
- **Convert** (`POST /retail/quotes/:id/convert`, Idempotency-Key required): makes a bill at the quoted prices (order
  hook, `priceNote` "Quote QT-…", even if list prices changed since) and either
  - `settle: 'account'`: charges the contractor's account at once (credit limit checked) → invoice issued, stock off; or
  - `settle: 'till'`: parks the bill as held "Quote QT-…" for the till (cash, card, part payment; invoice when paid).
  The quote is claimed first, so a double click or a second clerk gets `QUOTE_CONVERTED`, never a second bill.
- Screens **Quotes** (`/retail/quotes`, `/retail/quotes/new`, `/retail/quotes/:id`): list by status, editor with item
  search and decimal quantities, view with print, status actions and the two convert buttons.
- Permission: new `retail.quote.manage` (cashiers get it in new businesses); converting also needs
  `orders.order.create` + `payments.payment.take`.

## API
| Method | Path | |
|---|---|---|
| GET / POST | `/api/v1/retail/trade-accounts` | list (standing, summary) / open a new contractor |
| GET / PUT | `/api/v1/retail/trade-accounts/:customerId` | terms and standing / change terms, limit, active |
| GET | `/api/v1/retail/trade-accounts/:customerId/statement?from&to` | statement + ageing |
| GET / POST | `/api/v1/retail/quotes` | list (`status`, incl. `expired`; `customerId`; `q`) / create |
| GET / PATCH | `/api/v1/retail/quotes/:id` | quote (+ bill and invoice) / edit and re-price |
| POST | `/api/v1/retail/quotes/:id/status` | sent, accepted, declined, cancelled |
| POST | `/api/v1/retail/quotes/:id/convert` | `{ settle: 'account' \| 'till' }` |

## Seeds and demo
- Sample catalogue `prisma/seed/catalog/data/hardware-store.seed.js`: 73 items, 16 sold by measure (copper wire, flexible
  cable, PVC conduit, GI / PVC / CPVC pipe, garden hose, nylon rope, chain, shade net by the metre; loose nails,
  concrete nails, drywall screws and binding wire by the kg).
- Demo (`RETAIL_DEMO.HARDWARE_STORE`): rope by the metre, Romex by the foot, loose nails by the lb, and contractor
  **Rivera Construction** (10% trade, 30-day terms, $2,000 limit).

## Tests
- Backend `tests/e2e/hardware-store.workflow.test.js` (9): provisioning, fractional sale and stock, trade account
  permissions, trade price + charge on account + credit limit + payment, quote → invoice on account at quoted prices with
  idempotent retry, walk-in quote → held bill → paid at the till, expiry and renewal, overdue + statement ageing,
  Supermarket without the modules.
- Frontend unit: `trade.rules.test.js`, `trade.schema.test.js`, shared-parity; browser `e2e/hardware-store.mjs` (6 steps).

## Not built
Offline lookup of trade terms (an offline till sells a contractor at list price; the server applies trade prices on
sync), price tiers per category, delivery notes / dispatch for site deliveries, e-mailing quotes and statements,
part-converting a quote, stock reservation for accepted quotes, project / job accounts under one contractor.
