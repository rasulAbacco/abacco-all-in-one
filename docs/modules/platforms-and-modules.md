# Platforms and modules

Generated from `backend/src/shared/config/businessTypes.js` and `modules.js` (the single source of truth, copied to the frontend by `scripts/sync-shared.js`). A platform is configuration: engine, theme, POS mode, order types, labels and default modules (plus food-engine feature flags: `counterService`, `barService`, `juiceService`, `comboDeals`, `pickupScreen`; see fast-food.md and pickup-screen.md). Plans decide which modules a subscription may enable.

| Platform | Key | Engine | Scope | POS mode | Order types | Default modules |
|---|---|---|---|---|---|---|
| Restaurant | `RESTAURANT` | food | Phase 1 (full) | restaurant | DINE_IN, TAKEAWAY, DELIVERY | 30 |
| Pub & Bar | `PUB_BAR` | food | Phase 2 (basic) | restaurant | DINE_IN, TAB, TAKEAWAY | 25 |
| Coffee shop | `COFFEE_SHOP` | food | Phase 2 (basic) | counter | TAKEAWAY, DINE_IN, PICKUP | 23 |
| Juice center | `JUICE_CENTER` | food | Phase 2 (basic) | counter | TAKEAWAY, PICKUP | 23 |
| Fast food | `FAST_FOOD` | food | Live 2026-12-09 (15th platform) | counter | TAKEAWAY, DINE_IN, PICKUP | 26 |
| Supermarket | `SUPERMARKET` | retail | Phase 1 (full) | retail | COUNTER | 27 |
| Hardware store | `HARDWARE_STORE` | retail | Live 2026-12-10 (see hardware-store.md) | retail | COUNTER | 28 |
| Sports store | `SPORTS_STORE` | retail | Phase 2 (basic) | retail | COUNTER | 24 |
| Fruits & veggies | `FRUITS_VEGGIES` | retail | Phase 2 (basic) | retail | COUNTER | 24 |
| Dental clinic | `DENTAL_CLINIC` | health | Phase 2 (basic) | none |  | 18 |
| Skin & cosmetic clinic | `SKIN_CLINIC` | health | Phase 2 (basic) | none |  | 18 |
| General clinic | `GENERAL_CLINIC` | health | Phase 2 (basic) | none |  | 17 |
| Hospital | `HOSPITAL` | health | Phase 2 (basic) | none |  | 19 |
| Hotel | `HOTEL` | special | Phase 2 (basic) | counter | COUNTER | 22 |
| Liquor wholesaler | `LIQUOR_WHOLESALER` | special | Phase 2 (basic) | retail | COUNTER, DELIVERY | 27 |

## Modules

| Key | Name | Engine |
|---|---|---|
| `dashboard` | Dashboard | core (always on) |
| `catalog` | Products & catalog | core |
| `inventory` | Inventory | core |
| `purchasing` | Purchasing & suppliers | core |
| `customers` | Customers | core |
| `crm` | CRM | core |
| `loyalty` | Loyalty & gift cards | core |
| `houseAccounts` | House accounts / dues | core |
| `orders` | POS & orders | core |
| `payments` | Payments | core |
| `billing` | Billing & invoices | core |
| `tax` | Tax | core |
| `cash` | Cash register | core |
| `expenses` | Expenses | core |
| `reports` | Reports | core |
| `advancedReports` | Advanced analytics | core |
| `staff` | Staff | core |
| `timeClock` | Time clock | core |
| `shifts` | Shifts & leave | core |
| `notifications` | Notifications | core (always on) |
| `files` | Files | core |
| `importExport` | Import / export | core |
| `audit` | Audit log | core (always on) |
| `devices` | Devices & hardware | core |
| `integrations` | Integrations | core |
| `multiBranch` | Multi-branch | core |
| `tables` | Tables & floor plan | food |
| `kds` | Kitchen display (KDS) | food |
| `reservations` | Reservations | food |
| `recipes` | Recipes & costing | food |
| `waste` | Waste log | food |
| `delivery` | Delivery & online orders | food |
| `kiosk` | Self-order kiosk / QR | food |
| `tabs` | Bar tabs | food |
| `ageCheck` | Age & ID checks | food |
| `foodSafety` | Food safety logs | food |
| `production` | Production batches | food |
| `barcode` | Barcode scanning | retail |
| `scale` | Weighing scales | retail |
| `returns` | Returns & exchanges | retail |
| `batches` | Batches & expiry | retail |
| `priceLabels` | Price changes & labels | retail |
| `picking` | Online order picking | retail |
| `serviceJobs` | Service jobs | retail |
| `tradeIns` | Trade-ins | retail |
| `quotes` | Quotes & estimates | retail |
| `tradeAccounts` | Trade / contractor accounts | retail |
| `produce` | Produce receiving & spoilage | retail |
| `hotelRooms` | Rooms | special |
| `hotelReservations` | Room reservations | special |
| `folios` | Folios | special |
| `housekeeping` | Housekeeping | special |
| `liquorLicences` | Licences | special |
| `liquorRoutes` | Routes | special |
| `liquorDeliveries` | Deliveries | special |
| `exciseReports` | Excise reports | special |
| `patients` | Patients | health |
| `appointments` | Appointments | health |
| `encounters` | Encounters | health |
| `clinicalNotes` | Clinical notes | health |
| `treatmentPlans` | Treatment plans | health |
| `toothChart` | Tooth chart | health |
| `injectables` | Injectables & photos | health |
| `labResults` | Lab results | health |
| `admissions` | Admissions & beds | health |
| `consent` | Consent forms | health |
| `healthBilling` | Patient billing | health |
| `healthCompliance` | PHI access & compliance | health |
