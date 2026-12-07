# Self-order kiosk and table QR (food engine, module `kiosk`)

Guests order without staff: on an in-store **kiosk** (full-screen, `/kiosk`) or on their **phone** from a QR code on the
table (`/order/<code>`). Orders go to the KDS and show on the POS Table View.

## Credentials (never a staff token)
| Who | Header | How it is issued | How it is revoked |
| --- | --- | --- | --- |
| Kiosk | `Authorization: Kiosk <device token>` | Back office → Kiosk & QR ordering → Add kiosk → pairing code typed on `/kiosk` (`POST /device/pair`) | Remove the kiosk / New code (device token version) |
| Table QR | `Authorization: Table <code>` | `GET /food/kiosk/qr-codes` (printable sheet). Code = `q1.<business>.<table>.<version>.<HMAC>` | Replace codes (`POST /food/kiosk/qr-codes/rotate`) bumps the QR version |
| Order status | `X-Order-Token` | Returned when an order is placed (12 h) | expires |

The business, plan and modules come from the credential, never from a header. Staff access tokens are refused
(`SELF_ORDER_TOKEN_REQUIRED`). Rate limits: per IP before the credential check, then per kiosk / table.

## Public API (`/api/v1/self-order`)
- `GET /session` — mode (kiosk / qr), table, branding, order types, pricing settings; renews a kiosk token near expiry.
- `GET /menu` — open categories, items (sold out shown), combos (BUNDLE products with contents), live offers (promotions), featured.
  No cost, stock, SKU or barcode. Age-restricted and weighed items are not offered.
- `POST /orders` — `{ clientId, orderType?, customerName?, notes?, tent?, lines: [{ productId, variantId?, modifierIds, quantity, notes? }] }`.
  No prices from the client. Idempotent on `clientId`.
  - Kiosk: new order, channel `kiosk`, pay at the counter. Kitchen timing setting: `after_payment` (default: sent to the
    KDS when the cashier takes the payment) or `on_order`.
  - Table QR: joins the table's open bill (or opens one, DINE_IN, channel `qr`); sent to the kitchen if `qrSendToKitchen`.
- `GET /orders/:id` (+ `X-Order-Token`) — status and kitchen stage (sent → preparing → ready → served).
- `POST /table/request` — `{ kind: 'waiter' | 'bill' }` (QR only) → `food.table.request` event → alert on the Table View.

## Settings (`food_settings.data.kiosk`, edited on Kiosk & QR ordering)
`enabled, qrEnabled, welcomeTitle, welcomeSubtitle, accentColor, orderTypes, kitchenTiming, qrSendToKitchen, askName,
featuredProductIds, idleSeconds, qrVersion` (qrVersion only changes through "Replace codes").

## Offers and combos
Offers are the core promotions (module `promotions` must be on for the business: Settings → Modules, included in the
trial and Food Premium plans). Combos are catalogue products of kind BUNDLE ("combo items").

## Staff side
- Table View: kiosk / QR badges, "Pay at counter", a "Kiosk · eat here" section for kiosk dine-in orders, QR tag on tables,
  live "called a waiter / asked for the bill" alerts.
- KDS ticket header: `KIOSK · <name> · Tent <n>` or `TABLE QR`.

## Paying on the kiosk (card reader or counter)

- Settings (`food_settings.data.kiosk`): `cardPayments` `off | stripe | test`, `payAtCounter` (boolean), `stripeKeyEnc`
  (the business's Stripe secret or restricted key, encrypted with `ENCRYPTION_KEY`; write-only through `stripeSecretKey`,
  the API only returns `stripeKeySet`). `test` is refused in production. At least one option must stay on.
- Each kiosk device needs its Stripe Terminal reader id in `device.settings.stripeReaderId` (Kiosk & QR ordering →
  In-store kiosks). Without a reader the kiosk only offers the counter.
- The session returns `payment.options` (`card`, `counter`). `POST /self-order/orders` takes `payment: 'card' | 'counter'`.
  Card orders go to the kitchen when paid (afterPaid hook).
- Card flow (all with `X-Order-Token`, kiosk credential, same kiosk only):
  - `POST /orders/:id/payment` creates a `card_present` PaymentIntent (metadata orderId / businessId, idempotency key per
    attempt) and asks the reader to collect it.
  - `GET /orders/:id/payment` (polled every 2 s): the server asks Stripe; on `succeeded` it checks the order id and
    currency, then records a CARD payment (provider `kiosk`, last 4 only) in one transaction, idempotent on the intent id.
  - `POST /orders/:id/payment/cancel` `{ payAtCounter }` stops the reader, checks for a last-moment success, cancels the
    intent and optionally switches the order to "pay at the counter".
  - `POST /orders/:id/payment/simulate` (test only): Stripe test key → Stripe's simulated reader; test mode → records a
    pretend card payment.
- The kiosk never receives card data. After 2 minutes on the card screen it falls back to the counter (or starts over).

## Kiosk look and feel

Animated attract screen built from the menu (photo columns, floating "today's pick", deals ticker; emoji + gradient
tiles for items without photos), dark glass type picker, card reader animation, confetti on the order number. Motion
lives in `frontend/src/engines/food/modules/kiosk/kiosk.css` and is switched off for `prefers-reduced-motion`.

## Pay by phone (QR on the kiosk)

- Setting `phonePay`: `off | upi | stripe` (+ `upiId`, `upiName` for UPI). Session `payment.options` gains `phone`,
  `payment.phoneMode` says which. `POST /self-order/orders` takes `payment: 'phone'`.
- `POST /orders/:id/payment` `{ method: 'phone' }` returns `qrSvg` (server-made QR):
  - `stripe`: a Stripe Checkout page for the balance (cards, Apple Pay, Google Pay), idempotency key per attempt,
    expires after ~30 min, success page `/pay-done`. The kiosk polls `GET /orders/:id/payment`; the server reads the
    session from Stripe and records the payment (provider `kiosk`, reference = PaymentIntent) once; the kitchen fires.
  - `upi` (INR only): `upi://pay?pa=…&am=…&tn=Order N&tr=…`. No gateway, so no automatic confirmation: the guest taps
    "I've paid" (`POST /orders/:id/payment/claim`), the order moves to the counter with `selfOrder.upiClaimed` and a
    "UPI paid? Check" badge on the Table View; staff check their UPI app and take the payment as UPI on the POS.
- Cancel (`/payment/cancel`) expires an open Stripe page after checking it was not paid at the last moment.
