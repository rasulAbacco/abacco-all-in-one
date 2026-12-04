# Add business / buy a platform, and plan upgrades

Owners (the account's Super Admin) can add another business on any of the 14 platforms, choose a plan, pay with
Stripe hosted Checkout, and upgrade an existing business from trial to paid, all from the back office.

## Where it is in the app
- Sidebar, under the menu: **＋ Add business** (owners only), at `/businesses/new`.
- Header business switcher: last option **＋ Add business…** (owners only).
- Sidebar **Admin → Plan & billing** (`/subscription`, needs `subscription.manage`): current plan, upgrade, invoices.
- The plan banner (trial ending, grace, limited) links to Plan & billing.

## Flow
1. Pick a platform (grouped by engine). Platforms switched off in Platform Admin show "Not available".
2. Pick a plan: **Free trial** or a paid plan that fits the platform (plan config: `engines` / `businessTypes`,
   public, not archived). Monthly or yearly.
3. Enter the business name (email, phone, time zone optional) and submit.
4. The business is created on the free trial (roles, tax, register, payment methods, engine defaults), the app
   switches to it at once (same session, no sign-out), then:
   - paid plan and Stripe configured → Stripe Checkout opens for the new business;
   - Stripe not configured → the business stays on its trial with a notice; upgrade later from Plan & billing.
5. After paying, Stripe returns to `/subscription/return`. The server reads the session from Stripe, switches the
   plan to ACTIVE, starts the period (1 or 12 months) and issues a platform invoice. The Stripe webhook does the
   same as a backup; whichever runs first wins and the other is a no-op.

## API
| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/businesses/catalog` | Account level. Platforms + sellable plans + `payments: { stripe, mode }` + `canAdd`. |
| POST | `/api/v1/businesses` | Owner only. `{ type, name, email?, phone?, timezone?, planKey?, interval? }`. Optional `Idempotency-Key` (replays the same business). Always starts on trial; `planKey` is checked against the platform. |
| GET | `/api/v1/subscription/options` | Current plan, sellable plans for this business, payments status. |
| POST | `/api/v1/subscription/checkout` | Owner only, `Idempotency-Key` required. `{ planKey, interval }` → `{ checkoutUrl, sessionId }`. 422 `PAYMENTS_NOT_CONFIGURED` without Stripe keys; 409 `ALREADY_SUBSCRIBED` when already paying by Stripe. |
| POST | `/api/v1/subscription/checkout/confirm` | `{ sessionId }` → `pending`, `expired` or `active` (applies the plan once). |
| POST | `/webhooks/stripe` | `checkout.session.completed` activates; `invoice.paid` renews (first invoice skipped, repeats ignored). |

## Safety rules
- Card data never reaches Abacco (Stripe-hosted page). Logs hold Stripe error codes only, never keys or card data.
- Plan, business and account are taken from metadata Abacco set on the session, read back from Stripe or from a
  signature-verified webhook. A session of another business returns 404.
- Activation runs in one transaction under a per-subscription advisory lock, keyed by the Stripe invoice id.
- Stripe create calls send an Idempotency-Key derived from the client's key; the API stores responses too.

## Configuration (backend `.env`, never committed)
- `STRIPE_SECRET_KEY` (test: `sk_test_…`), `STRIPE_WEBHOOK_SECRET` (`whsec_…`), `APP_URL` (where Stripe sends the
  owner back, e.g. `http://localhost:5173`). See `backend/.env.example`.

Code: `backend/src/core/businesses`, `backend/src/core/subscriptions/checkout.service.js`,
`backend/src/integrations/payments/stripe.billing.js`, `backend/src/webhooks/index.js`,
`frontend/src/core/businesses`, `frontend/src/core/subscriptions`.
Tests: `backend/tests/integration/add-business.test.js`, `subscription-checkout.test.js`,
`frontend/src/core/businesses/pages/AddBusinessPage.test.jsx`.
