# Pickup screen (order-number calling)

A shared **food-engine** feature, like the screens in fast-food chains: a customer TV with order numbers under **Preparing** that move to **Ready · please collect** when the kitchen bumps them, a big call-out with a chime and the number spoken, and a staff **pickup counter** to mark orders ready, call them again and hand them over.

## Where it is on

Config `pickupScreen` in `shared/config/businessTypes.js` (or the Coffee shop's `counterService.pickupBoard`). Which orders get a number and show is decided by `pickup.rules.js → showsOnPickup()`: no table, order type in `pickupScreen.orderTypes` or channel in `pickupScreen.channels`; never DELIVERY or TAB, never a kiosk dine-in order brought to a table tent.

| Platform | Orders on the screen | Why |
| --- | --- | --- |
| Fast food | Counter, takeaway, eat-in and kiosk orders | Everything is collected at the counter |
| Coffee shop | Counter, takeaway, eat-in and kiosk orders | Replaces the old pickup board (same URL) |
| Juice center | Counter, takeaway, eat-in and kiosk orders | Same counter service |
| Restaurant | Takeaway / pickup and kiosk orders (not table or delivery orders) | Waiters bring table food |
| Pub & bar | Takeaway food only | Tabs and tables are served at the table / bar |
| Hotel, retail, health | Off | No kitchen hand-off (room service goes to rooms) |

## Order numbers
`assignCallNumber` (order hook `beforeCreate`, `engines/food/pickup/pickup.service.js`) gives every order that shows the next number of the business's day: sequence `call:<YYYY-MM-DD>` in the business time zone, so numbers are short (1, 2, 3 …) and restart at 1 every day per business. Stored as `order.meta.callout = { number, name }`; printed on the receipt ("Order #n") and the kitchen ticket (`CALL n · Name`), shown on the KDS (`#n Name`), and used as the kiosk's "your number".

## Stages
`pickupStage()` (pure, shared with the frontend):
- **Preparing**: tickets on the KDS not all READY (or, with no kitchen display module, every numbered order until marked ready).
- **Ready**: every live ticket READY (KDS bump, expo, or "Ready" on the pickup counter), or `meta.pickup.readyAt` for orders without tickets.
- **Collected**: every ticket SERVED (expo "served" or "Collected"), or `meta.pickup.collectedAt`.
Orders with nothing for the kitchen (a can of soda) and unpaid kiosk orders waiting for the till do not show.

## Realtime
The kitchen calls `announcePickup()` after every ticket move: when the last ticket of a numbered order turns READY it emits **`pickup.ready`**, when all are SERVED **`pickup.collected`** (transactional outbox → Socket.IO room `biz:<id>`). The counter emits **`pickup.called`** (call again) and **`pickup.recalled`**. Screens refetch on `kds.`, `order.` and `pickup.` events and every 4 s as a fallback, so a screen without a socket still updates.

## API (`/api/v1/food/pickup`, module `orders`, guard `requirePickup`)
| Method | Path | Permission | What |
| --- | --- | --- | --- |
| GET | `/board` | `orders.order.view`, `food.kds.view` or `food.pickup.manage` | Preparing / ready / collected with call number, first name, items, times, calls, plus screen settings |
| POST | `/orders/:orderId/ready` | `food.pickup.manage` or `food.kds.update` | Bumps every ticket still in the kitchen to READY (no tickets: marks ready) |
| POST | `/orders/:orderId/call` | + `orders.order.create` | Call again: screens chime and speak the number again; it moves to the front |
| POST | `/orders/:orderId/collected` | + `orders.order.create` | Handed over: ready tickets SERVED, leaves the screen |
| POST | `/orders/:orderId/recall` | `food.pickup.manage` or `food.kds.update` | Back to preparing (ready tickets → IN_PROGRESS) |

`/food/counter/board` and `/food/counter/orders/:id/collected` (Coffee shop) now call the same service.

## Screens
- **`/pickup` — customer TV** (`modules/pickup/pages/OrderStatusPage.jsx`, own layout `layouts/PickupLayout.jsx`): dark full-screen display in the platform colour; business name, headline, clock, Live / Offline, sound and full-screen buttons; Preparing column (small tiles) and Ready column (large tiles, newest call first with a glow); first names only. Each new ready number (or "Call again") shows a full-screen banner "ORDER 42 · Ana · Please collect your order", plays a two-tone chime (Web Audio, no sound file) and speaks the words (browser speech synthesis), one order after another. Numbers already ready when the screen opens are not called. Browsers need one tap before sound: the screen shows "Tap anywhere to turn on the chime and voice"; the sound button is remembered per device. Ready numbers drop off after the time-out even if nobody pressed Collected. `/pickup?view=staff` (old Coffee shop link) goes to the counter.
- **`/pickup/counter` — staff pickup counter** (`PickupCounterPage.jsx`, KDS layout, dark / light): Preparing (items, type, kiosk, minutes; **Ready**), Ready (**Call again**, **Collected**, back to preparing), Collected (recent); find by order number; links to the customer screen (new tab), kitchen display and POS.
- Counter POS strip (Coffee shop, Juice center, Fast food) shows the ready / making numbers and links to the pickup counter.
- Navigation: "Pickup counter" and "Pickup screen (TV)" for platforms with a pickup screen.

## Settings (`food settings.pickup`, Settings page card "Pickup screen")
`chime` (on), `announce` (voice, on), `showNames` (on), `clearReadyAfterMinutes` (20; 0 = until collected), `collectedShown` (8), `headline` (""), `voiceTemplate` ("Order {number}{name}, please collect your order"; must contain `{number}`; `{name}` becomes ", Ana").

## Tests
Backend `fast-food.workflow.test.js` (pickup flow and events), `coffee-shop.workflow.test.js` (board and collected through the old URLs; Restaurant takeaway now numbered), `restaurant.self-order.test.js` (kiosk number = pickup number, ticket `CALL n · Sam` + `KIOSK`). Frontend `pickup.rules.test.js` (platforms, eligibility, stages, words, time-out), `announcer.test.js` (queue order, sound / voice off), navigation, parity of `pickup.rules.js`.

## Not built
A pickup screen signed in with a device code instead of a staff login (the TV stays signed in as a staff member), voices other than the browser's, languages other than English for the spoken words (the template is editable), SMS / WhatsApp "your order is ready" messages, a delivery-driver handover column.
