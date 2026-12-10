# Fast food platform

Fast food is the **15th platform** (approved by Abacco on 2026-12-09; the locked spec listed 14). It runs on the **food engine** as configuration only: `FAST_FOOD` in `shared/config/businessTypes.js` (`posMode: 'counter'`, `counterService`, `comboDeals`, `pickupScreen`). There is no Fast food code of its own: the platform folder `frontend/src/engines/food/platforms/fast-food/` only lists the shared screens it uses. Restaurant, Pub & bar, Coffee shop and Juice center are unaffected.

## What it reuses

| Need | Shared piece | Notes |
| --- | --- | --- |
| Counter till | Coffee shop counter POS (`CoffeePosPage`, mounted on `/pos` for every `counterService` platform) | Pay first, daily order number, optional name ("Name for the order"), customer and repeat order (`usual`). No tip prompt, cup labels or stamp card (config off); loyalty points / gift cards stay available |
| Meal deals | Juice center combo builder (`/food/combos`, `combos.service.js`) | Route guard is now `requireCombos()`: config `comboDeals` (Fast food, Juice center) or `juiceService.combos`. Burger + side + drink with upcharges; each pick's recipe comes off stock |
| Kitchen | Shared KDS: new businesses get **Grill**, **Fryer** and **Drinks & desserts** stations | Tickets carry `CALL n · Name`; the KDS shows `#n Name` |
| Kiosk | Shared self-order kiosk (`kiosk` module) | Kiosk orders get the same daily number and show on the pickup screen |
| Takeaway tracking | Shared **pickup screen** (see [pickup-screen.md](pickup-screen.md)) | Customer TV + staff pickup counter, chime and spoken number |
| Recipes, waste, food safety, reports | Shared food modules | "Counter reports" (speed of service), menu & sales reports |

## Config

```js
FAST_FOOD: {
  engine: 'food', posMode: 'counter', launch: 'full', theme: { primary: '#DC2626', accent: '#F59E0B' },
  labels: { foodSettings: 'Store settings', counterReports: 'Counter reports', callName: 'Name for the order (optional)', … },
  modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'kds', 'recipes', 'loyalty', 'waste', 'kiosk', 'foodSafety', 'shifts'],
  roles: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'CREW', 'CHEF', 'STOCK_CLERK'],
  orderTypes: ['TAKEAWAY', 'DINE_IN', 'PICKUP'],
  counterService: { callNumbers: true, pickupBoard: true, usual: true },
  comboDeals: true,
  pickupScreen: { orderTypes: ['TAKEAWAY', 'DINE_IN', 'PICKUP', 'COUNTER'], channels: ['kiosk'] },
}
```

- **Plans**: food plans are engine-wide, so Fast food sells on Food Starter / Pro / Premium with no plan change. The kiosk module is in Food Premium (and the trial), as for Restaurant.
- **Role**: new **Crew member** (`CREW`): cashier rights + kitchen screen (`food.kds.view`, `food.kds.update`), pickup counter (`food.pickup.manage`) and `food.waste.log`. It cannot set up meal deals or change settings. Like other new roles it reaches businesses created from now on.
- **Permission**: `food.pickup.manage` (mark ready, call again, back to preparing, hand over).
- **Provisioning**: no floor or tables; stations Grill (grill, 6 min), Fryer (kitchen, 6 min), Drinks & desserts (cold, 3 min).
- **No migration**: pickup state lives in `orders.meta` (`callout`, `pickup`), settings in `food_settings.data.pickup`.

## Seeds and demo
- Catalog starter (`prisma/seed/catalog/data/fast-food.seed.js`, India, ₹, GST 5%): 55 items in burgers, fried chicken, wraps & rolls, sides, rice bowls, drinks, desserts and packaged goods, with burger extras, spice level, dips and ice.
- Demo (`FOOD_DEMO.FAST_FOOD`): burgers (Single / Double, recipe per size), chicken, sides, drinks and desserts with recipes (patties, buns, fries by weight, syrup), and three meal deals built with the combo builder: **Burger Meal** (burger + side + drink, upcharges), **Bucket Meal (8 pc)** (two sides, two drinks) and **Kids Meal**.

## Website
Industries page and Platforms page: Fast food is **Live** (`core/marketing/data/industries.js`, `platforms.js`), timeline stage "Fast food live", Help and Register copy list it.

## Tests
- Backend `tests/e2e/fast-food.workflow.test.js` (6): provisioning (stations, Crew role, modules, combos, pickup board), daily numbers and `CALL n · Name` ticket, a meal deal split across grill and fryer with Ready only when both are bumped (one `pickup.ready` event), call again / collected / events, Crew mark ready and back to preparing, pickup settings validation and permissions, Pub & bar takeaway vs dine-in and retail without a pickup screen.
- Unit: `platformAvailability` (6 live), catalog seed (55 items, idempotent), navigation for Fast food and Crew, pickup rules and call-out queue.

## Not built
Drive-thru lane screen and order-confirmation display, delivery-app menus, "upsize" prompts on the till, per-store menu boards (digital signage), an expo station view per order type.
