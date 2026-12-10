# Pub & bar platform

Pub & bar runs on the **food engine** as a config-driven platform (`PUB_BAR` in `shared/config/businessTypes.js`, `posMode: 'restaurant'`, `barService: { tabs, tabLimits, happyHour, measures }`). It reuses the Restaurant modules (tables, menu, modifiers, recipes and stock, kitchen display, payments, cash register, reports) and adds a bar layer. Restaurant and Coffee shop are unaffected: every bar route is guarded by `requireBar(feature)` (`FEATURE_OFF` when the type has no `barService`).

## What it adds

| Area | Backend | Frontend |
| --- | --- | --- |
| Bar tabs | `engines/food/bar/bar.service.js`: open (name must be unique among open tabs, card on file, pre-auth, limit), update, "same again" (repeats the last sent round), hold / resume, close through the normal payment flow. Routes `/food/tabs` | `platforms/pub-bar/pages/BarTillPage.jsx`: tab rail, new round, Send round, Same again, Hold / Resume, Close tab, Pay now (takeaway). `?view=tables` opens the Restaurant table view |
| Tab limits | `afterLinesAdded` hook: going over `meta.limitCents` needs `food.tab.overlimit` or a manager override (409 `OVERRIDE_REQUIRED`) | Limit bar on the tab, override prompt |
| Happy hour | `FoodHappyHour` rules (days, start/end time, overnight windows, percent off / amount off / fixed price, products or categories). New core hook `priceLines` prices each line when it is added and locks it: `regularPriceCents` and `priceNote` "Happy hour: name" on `OrderLine`. Lowest price wins; a manual price is never changed; a price is never raised. Routes `/food/happy-hours` (list, now, report, create, update, delete) | `/food/happy-hours`: rules form and sales report; banner on the till; struck-through regular price on tab lines |
| Stock by measure | Bottles and kegs are ingredients kept in litres (1 ml precision) with `attributes.bar = { container, sizeMl }`, cost per litre. Pours are menu items whose variants (pint, half, single, double, glass) each have a recipe in ml, so stock comes off on payment as for any recipe | `/food/bar-stock`: bottles & kegs with "1 keg + 47.7 l" stock, value, par, poured today, pour cost %, add container, receive, add pours |
| Kegs | `FoodKeg`: tap, ran out, change keg. Changing or emptying a keg works out the loss (size minus pours since tapping) and books it as waste | Tap / change / ran out on each keg card, keg history |
| Bar count | `FoodBarCount` (`BC#####`): full containers + partial (ml or tenths), posts `COUNT` movements, variance in ml and at cost | Bar count sheet |
| Report | `GET /food/bar-stock/report?from&to`: poured, received, waste, variance per container, kegs emptied | Bar stock → Report |

Permissions: `food.happyhour.manage`, `food.keg.manage`, `food.tab.overlimit`. The Bartender role gets `food.kds.update`, `food.keg.manage` and `food.waste.log` (new businesses only; existing roles are not changed).

Migration: `20261209120000_pub_bar` (three tables with RLS; kegs have no delete grant, counts are insert/select only; two columns on `order_lines`).

Shared rules: `engines/food/bar/bar.rules.js` (pure; copied to the frontend by `scripts/sync-shared.js`, checked by the parity test).

## Demo
`PUB_BAR` demo: House Lager (50 l), IPA and Stout (30 l) kegs tapped; whiskies, gin, tequila, rum, red wine bottles; pints/halves and singles/doubles with recipes; "Weekday happy hour" (25% off draught, Mon–Fri 16:00–19:00) and "House spirits $5" (16:00–18:00).

## Tests
- Backend `tests/e2e/pub-bar.workflow.test.js` (9): keg and bottle set-up with pours, happy-hour pricing in and out of hours, tab with card and limit plus same again, limit override and ID check, hold / resume / pay with stock off in ml, keg change and loss, bar count variance, reports, Restaurant unaffected.
- Unit: bar rules (parity), till helpers, forms, navigation.

## Known limits / not built
- Pours on a tab that is still open come off stock when the tab is paid, so keg loss worked out while tabs are open can be slightly high.
- Not browser-tested yet (no `pub-bar.mjs`).
- Not built: card pre-auth with a real processor (amount is stored only), tab transfer between staff, split tab by round, drink specials by customer group, ID scanner hardware.
