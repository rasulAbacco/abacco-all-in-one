# Coffee shop platform

The Coffee shop runs on the **food engine** as a config-driven platform (`COFFEE_SHOP` in `shared/config/businessTypes.js`, `posMode: 'counter'`, `counterService: {...}`). It reuses the Restaurant modules (menu, modifiers, recipes and stock, kitchen display, payments, cash register, reports) and adds a counter-service layer. Restaurant and the other food platforms are unaffected: everything below is switched on only when the type config has `counterService`.

## What it adds

| Area | Backend | Frontend |
| --- | --- | --- |
| Counter POS | `engines/food/counter` hooks: daily call number (`call:<day>` sequence) and call name on every order (`meta.callout`), stamp earn / redeem / reverse | `platforms/coffee-shop/pages/CoffeePosPage.jsx`: pay first, call name, customer, "the usual", stamp card, tip prompt, cup labels; offline sales queue like the Restaurant counter |
| Drink builder | Modifier groups Milk, Make it (hot / iced / blended), Shots, Syrups; modifiers can carry an ingredient so oat milk or an extra shot takes stock; recipes per size (`FoodRecipe.variantId`) | Reuses `ModifierModal` and `MenuGrid` from the ordering module |
| Barista screen | Tickets carry `CALL n · Name`; `POST /food/kitchen/tickets/:id/remake` (RUSH ticket with the reason, audited as `kds.ticket.remade`); `GET /food/kitchen/tickets/:id/recipes` (recipe for the size ordered) | KDS ticket title "#n Name", Remake and Recipe buttons; speed timers as before |
| Pickup | Shared pickup screen ([pickup-screen.md](pickup-screen.md)); `GET /food/counter/board`, `POST /food/counter/orders/:orderId/collected` kept and call the same service | `/pickup`: customer TV (Preparing / Ready, chime + spoken number); `/pickup/counter`: staff hand-off (ready, call again, collected) |
| Loyalty | `Customer.stampCount` (migration `20261207120000_customer_stamp_card`), ledger `stamps` through `postCustomerLedger`; reward = one eligible drink at 100% off with comp reason "Stamp card reward"; void gives stamps back | Stamp card on the POS, free drink toggle; settings: stamps on / off, stamps per free drink |
| Cup labels | Bridge `POST /print/labels` (label printer, else kitchen, else receipt; `BRIDGE_LABEL_PRINTER`) | Printed after each sale (auto-print is a setting) or from the receipt; browser print when no Bridge |
| Reports | `GET /food/counter/report?from&to`: sales by size, 15-minute sales, top drinks, modifiers, speed of service per station, remakes, stamps | `/food/cafe-reports` |
| Settings | `food settings.counter`: `stampsEnabled`, `stampsRequired` (9), `stampCategoryIds`, `tipPercents` ([10,15,20]), `autoPrintLabels` | Café settings → Counter service card |

A checkout with a total of 0 (a free drink only) now closes as PAID (core payments change, covered by the coffee test).

## Tests
- Backend `tests/e2e/coffee-shop.workflow.test.js` (7): call numbers, tip, per-size stock, board, recipe and remake, stamp lifecycle including a free-only order and void reversal, the usual, report, Restaurant unaffected.
- Browser `frontend/e2e/coffee-shop.mjs` (10 steps) against the built app and seeded demo.
- Unit: tip, cup labels, stamps, counter cart store, navigation.

## Not built yet
Order-ahead with pickup times, subscriptions, roastery and wholesale beans, a bakery case screen, stamp clawback on refunds (void reverses them), a category picker for stamp-eligible drinks (setting exists; the API takes category ids).
