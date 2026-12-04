# Catalog starter seeds

Ready-made menus and product lists (50+ common items each) that you can load into an existing business.
Files: `backend/prisma/seed/catalog/` — one data file per platform in `data/`, the shared loader in `catalog.seeder.js`, the command in `index.js`.

| Platform | `--platform` | Items |
|---|---|---|
| Restaurant | `restaurant` | 84 menu items, 12 categories, 5 modifier groups (spice level, add-ons…), half/full and family-pack variants |
| Supermarket | `supermarket` | 89 grocery items with SKU, in-store barcode, unit, MRP, GST slab and opening stock; loose produce by weight with PLU |
| Pub & bar | `pub-bar` | 50 |
| Coffee shop | `coffee-shop` | 55 |
| Juice center | `juice-center` | 51 |
| Hardware store | `hardware-store` | 61 |
| Sports store | `sports-store` | 52 |
| Fruits & veggies | `fruits-veggies` | 62 |
| Hotel | `hotel` | 52 (room service, minibar, laundry, services; rooms are set up separately) |
| Liquor wholesaler | `liquor-wholesaler` | 51 case packs |

Clinics and the hospital are not included (no catalogue sales; their data is health data).

## How to run (from `backend/`)

```bash
npm run seed:restaurant                        # lists your restaurant businesses with their ids
npm run seed:restaurant  -- --business <id>     # seed one business
npm run seed:supermarket -- --all               # seed every supermarket business
npm run seed:catalog -- --platform coffee-shop --business <id>
npm run seed:catalog -- --platform all --all    # every business of every platform above
```

Options: `--business <id>` (comma-separated for several), `--all`, `--account <accountId>` (limit to one account), `--any-currency`.

## Rules

- **Safe to run again.** A product is skipped when the business already has the same SKU or the same name. Categories and modifier groups are matched by name. Nothing existing is changed or deleted, so edited prices stay.
- **Prices are in ₹ (INR).** Businesses whose currency is not INR are skipped unless you pass `--any-currency` (the same numbers are then loaded in that currency).
- **GST (INR businesses):** groups `GST 0%`, `GST 5%`, `GST 18%`, `GST 40%` (GST 2.0 slabs, CGST + SGST halves) and `Liquor - state VAT` (starts at 0%, set your state's rate) are added if missing. Each seeded product is linked to its group. The business default tax group is not changed. Check the slabs with your accountant.
- **Barcodes:** packed retail items get an in-store EAN-13 starting with `2`. Replace it with the barcode printed on the pack when you stock a specific brand.
- **Stock:** opening stock is booked once, through the normal inventory movement (`OPENING`, ref `catalog-seed`), only for products created in that run.
- Every created category and product is written to the sync change log, so POS devices and the Bridge pick them up. One audit entry (`catalog.seeded`) is written per business.
- Uses `MIGRATION_MAIN_URL` (privileged role) from `backend/.env`, like `npm run db:seed`.
