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
