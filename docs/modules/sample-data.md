# Sample menus and product lists

Every built platform ships a sample catalog of 50+ realistic items, so a new business can try the till straight away.

| Platform | Items | Extras |
|---|---|---|
| Restaurant | 84 | modifiers, sizes, kitchen stations |
| Pub & bar | 54 | 18 bottles / kegs (litres, with size), every pour by measure, 4 kegs on tap, 2 happy hours |
| Coffee shop | 55 | 16 ingredients, recipes per size, milk / shot / syrup extras take stock |
| Juice center | 51 | 44 ingredients: fruit and vegetables in kg with shelf life and a dated batch, recipes per size by weight |
| Fast food | 55 | 19 ingredients, recipes (patties, buns, fries by weight, syrup) |
| Supermarket | 89 | barcodes, PLUs for loose produce, GST slabs, opening stock |
| Hardware store | 73 | 16 sold by measure: cable, pipe, hose, rope and chain by the metre; loose nails, screws and binding wire by the kg |
| Sports, Fruits & veggies, Hotel, Liquor wholesaler | 51–62 | ready for when those platforms launch |

Clinics and the hospital have none (no catalogue sales; their data is health data).

## How it loads

- **New business** (Add business): "Start with a sample menu" is ticked by default. It loads after the business is created, in its own transaction, so a failure never blocks the new business.
- **Existing business**: Menu page (food) or Products page (retail / special) → **Load sample menu**. Owners and managers (`catalog.product.manage`). The button hides once everything is loaded.
- **Command line**: `cd backend && npm run seed:catalog -- --platform all --all` loads every business of every platform; `--platform pub-bar` alone lists the businesses to pick with `--business <id>`.
- **Demo seed**: `npm run db:seed` adds it on top of each demo business.

Safe to run again: items with the same SKU or name are skipped; categories, modifier groups, ingredients and happy hours are matched by name; recipes, opening stock, batches and tapped kegs are only made for things created in that run. Nothing that exists is edited or deleted. Each sample item has `attributes.seed = "<platform slug>"`.

Prices are rupees for INR businesses (with Tax 0 / 5 / 18 / 40 % groups and a 0 % liquor tax to set). Other currencies get the same menu at tidy local sample prices (`SAMPLE_PRICE_DIVISOR` in `sampleCatalog.js`) and keep their default tax group.

## Adding a platform

Add `backend/prisma/seed/catalog/data/<slug>.seed.js` (see the existing files for the format: categories with items, modifier groups, and optional `ingredients`, `recipe` / `variantRecipes`, `pourFrom`, `kegs`, `happyHours`) and list it in `data/index.js`. `tests/integration/catalog-seed.test.js` fails for any `launch: 'full'` platform without 50+ items.

Pictures: products and categories accept an `image` (https URL) in the data files; the shipped files have none, so items show their category colour and icon. Add pictures per item in the app.
