import { BUSINESS_TYPES, ENGINES } from '../../../shared/config/businessTypes.js';
import { MODULES } from '../../../shared/config/modules.js';

/**
 * What the public site may claim about each platform. The 15 configured platforms (names, engines, modules) come from
 * shared/config/businessTypes.js; launch status and marketing copy live here.
 */
export const STATUS = { LIVE: 'live', DEV: 'in-development', SOON: 'coming-soon' };
export const STATUS_LABEL = { live: 'Live', 'in-development': 'Developing', 'coming-soon': 'Coming soon' };

const S = STATUS;

/**
 * THE ONE PLACE TO CHANGE A PLATFORM'S STATUS (Platforms, Industries and Home pages all read it).
 * Values: S.LIVE (open for sign-up), S.DEV (Developing: built, still being tested), S.SOON (Coming soon: not sold).
 * Keys are the platform ids shown on /services (also the image file names, see platformMedia.js).
 * Set from CHECKLIST.md on 2026-12-14. A platform missing from this list shows as Coming soon.
 */
export const PLATFORM_STATUS = {
  // Food & drink
  restaurant: S.LIVE, 'pub-bar': S.LIVE, 'coffee-shop': S.LIVE, 'juice-center': S.LIVE, 'fast-food': S.LIVE,
  // Retail
  supermarket: S.LIVE, 'hardware-store': S.LIVE, 'sports-store': S.DEV, 'fruits-veggies': S.DEV,
  'book-store': S.SOON, 'clothing-store': S.SOON, 'furniture-store': S.SOON, 'toy-store': S.SOON, 'eyewear-store': S.SOON, 'electronics-store': S.SOON,
  // Hospitality & wholesale
  hotel: S.SOON, 'liquor-wholesaler': S.SOON, 'beverage-distributor': S.SOON,
  // Healthcare
  'dental-clinic': S.SOON, 'skin-clinic': S.SOON, 'general-clinic': S.SOON, hospital: S.SOON,
  pharmacy: S.SOON, 'fitness-center': S.SOON, 'sports-facilities': S.SOON, 'personal-trainer': S.SOON, 'hair-salon': S.SOON,
  // Transport & logistics
  'fleet-logistics-billing': S.SOON, 'bus-coach-ticketing': S.SOON, 'truck-freight-lorry-receipts': S.SOON, 'taxi-cab-fleet': S.SOON,
  // Courier & parcel
  'courier-booking-counter': S.SOON, 'last-mile-delivery': S.SOON, 'courier-franchise': S.SOON, 'cod-settlement': S.SOON,
  // Hotels, resorts & stays
  resort: S.SOON, 'homestay-guest-house': S.SOON, 'serviced-apartments': S.SOON, 'banquet-event-hall': S.SOON,
  // Construction
  'contractor-project-billing': S.SOON, 'building-materials-store': S.SOON, 'equipment-rental': S.SOON, 'ready-mix-aggregates': S.SOON,
  // Packaging
  'packaging-manufacturer': S.SOON, 'corrugated-box-carton': S.SOON, 'printing-label-press': S.SOON, 'packaging-material-supplier': S.SOON,
  // Manufacturing
  'textile-manufacturing': S.SOON, 'metal-manufacturing': S.SOON, 'furniture-manufacturing': S.SOON, 'food-manufacturing': S.SOON, brewery: S.SOON, 'corporate-gifts': S.SOON,
  // Real estate & property
  'real-estate-agency': S.SOON, 'architecture-firm': S.SOON, 'property-management': S.SOON, 'gardening-services': S.SOON, 'property-owner-association': S.SOON,
  // Trades & services
  handyman: S.SOON, 'it-hardware-support': S.SOON, 'solar-energy-systems': S.SOON, 'cleaning-services': S.SOON, 'hvac-services': S.SOON,
  // Professional & consulting
  'accounting-firm': S.SOON, 'marketing-agency': S.SOON, 'law-firm': S.SOON, 'talent-acquisition': S.SOON, 'audit-certification': S.SOON,
  // Nonprofit & other services
  'nonprofit-organization': S.SOON, 'environmental-agency': S.SOON, 'billboard-rental': S.SOON, photography: S.SOON, 'bike-leasing': S.SOON, 'software-reseller': S.SOON,
  // Education
  'school-management': S.SOON, 'college-management': S.SOON, 'coaching-center': S.SOON, 'training-institute': S.SOON,
  // Automotive
  'auto-garage': S.SOON, 'spare-parts-store': S.SOON, 'car-rental': S.SOON, 'vehicle-dealership': S.SOON,
  // Agriculture
  'agricultural-supply-store': S.SOON, 'farm-management': S.SOON, 'fertilizer-seeds-store': S.SOON,
  // Beauty & wellness
  'beauty-salon': S.SOON, 'spa-wellness': S.SOON, 'barber-shop': S.SOON,
  // Events & entertainment
  'event-management': S.SOON, 'cinema-theatre': S.SOON, 'party-rental': S.SOON,
};

/** Status of any platform id; Coming soon unless PLATFORM_STATUS says otherwise. */
export const statusOf = (id) => PLATFORM_STATUS[id] || S.SOON;

/** Platform id for a roadmap platform that only has a name: "Bus & coach ticketing" -> "bus-coach-ticketing". */
export const platformId = (name) => name.toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const COPY = {
  restaurant: {
    icon: 'restaurant',
    tagline: 'Dine-in, takeaway and delivery from one till, with the kitchen in sync.',
    highlights: ['Tables and floor plan with live table status', 'KOT and kitchen display (new, preparing, ready)', 'Split bills by item, seat or equal shares', 'Self-order kiosk and table QR ordering', 'Reservations, recipes and waste log', 'Takeaway keeps selling offline'],
  },
  supermarket: {
    icon: 'supermarket',
    tagline: 'A fast scan-and-pay till for busy lanes, with stock that keeps up.',
    highlights: ['Barcode scanning, quick keys and hotkeys', 'Weighed items and price-embedded scale labels', 'Hold and resume bills, returns and exchanges', 'Promotions, coupons and member prices', 'Batches, expiry and shelf labels', 'Multi-branch stock and price sharing'],
  },
  'pub-bar': {
    icon: 'pub',
    tagline: 'A bar till built around tabs, with happy hours that price themselves and stock counted by the pour.',
    highlights: ['Tab rail: open, hold and close tabs, card on file, tab limits and "same again"', 'Happy hours by day and time, locked on each drink when it is ordered', 'Bottles and kegs tracked in ml, with every pour taken off by its recipe', 'Kegs on tap with keg-loss and yield when you change them', 'Bar counts by full bottles and tenths, with variance at cost', 'Tables, bar and kitchen display, ID checks and split bills'],
  },
  'coffee-shop': {
    icon: 'coffee',
    tagline: 'Fast counter service for cafés: drinks built to order, called by name, and a stamp card for regulars.',
    highlights: ['Counter POS with call names and numbers, tips and "the usual"', 'Drink builder: sizes, milks, hot, iced or blended, extra shots and syrups', 'Barista screen with recipe per size, remakes and speed timers', 'Pickup screen with chime and spoken call-out, and cup labels from the bridge', 'Digital stamp card: buy 9, the 10th drink is free', 'Café reports: sales by size, every 15 minutes, speed of service'],
  },
  'juice-center': {
    icon: 'juice',
    tagline: 'A fast juice counter where every juice takes its fruit off stock by weight, and nothing spoils unnoticed.',
    highlights: ['Counter POS with call names, sizes, boosters, tips and a stamp card', 'Recipes per size by weight: a Large orange juice takes 900 g of oranges', 'Fruit stock with use-by dates, used first-to-expire', 'Waste by reason and one-tap write-off of anything past its use-by', 'Combo deals with choices, e.g. any two large juices', 'Cold-pressed runs, juice screen, pickup screen and juice reports'],
  },
  'fast-food': {
    icon: 'fastfood',
    tagline: 'Quick-service counters and kiosks: meal deals in two taps, a kitchen that bumps orders, and numbers called out on screen.',
    highlights: ['Counter POS with daily order numbers, names and repeat orders', 'Meal deals with choices: burger, side and drink, with upcharges', 'Kitchen display split by grill, fryer and drinks', 'Pickup screen: Preparing and Ready columns with a chime and the number spoken', 'Self-order kiosk orders join the same queue and screen', 'Recipes, waste log and counter reports with speed of service'],
  },
  'hardware-store': {
    icon: 'hardware',
    tagline: 'A trade counter till: cable by the metre, nails by the kg, contractors on account and quotes that become invoices.',
    highlights: ['Barcode POS with held bills, returns and exchanges', 'Sell by length or weight: 2.5 m of cable, 0.75 kg of nails, with stock to the gram', 'Contractor accounts with trade prices, credit limits and payment terms', 'Running balance, overdue alerts and printable statements', 'Quotes and estimates that turn into an invoice on account or a bill at the till', 'Service jobs: key cutting, tool repair and sharpening'],
  },
  'sports-store': { icon: 'sports', tagline: 'Retail for sports gear with trade-ins and team customers.', highlights: ['Trade-ins', 'Service jobs (stringing, fitting)', 'Loyalty and promotions'] },
  'fruits-veggies': { icon: 'produce', tagline: 'Sell by weight with fresh produce tracking.', highlights: ['Scale and weighed items', 'Produce and batch tracking', 'Waste-aware stock'] },
  hotel: { icon: 'hotel', tagline: 'Front desk, rooms, folios and housekeeping in one place.', highlights: ['Rooms and availability', 'Check-in, check-out and folios', 'Housekeeping and night audit'] },
  'liquor-wholesaler': { icon: 'liquor', tagline: 'Licence-checked wholesale with routes and delivery proof.', highlights: ['Licence-gated sales', 'Delivery routes with proof', 'Excise worksheets'] },
  'dental-clinic': { icon: 'dental', tagline: 'Appointments, tooth charts and treatment plans for dental practices.', highlights: ['Appointment scheduling', 'Tooth charting', 'Consent-gated treatment plans'] },
  'skin-clinic': { icon: 'skin', tagline: 'Records, injectables and packages for skin and cosmetic clinics.', highlights: ['Patient records', 'Injectables tracking', 'Clinic billing'] },
  'general-clinic': { icon: 'clinic', tagline: 'Patient records, schedules and billing for clinics.', highlights: ['Patients and providers', 'Signed clinical notes', 'Clinic billing'] },
  hospital: { icon: 'hospital', tagline: 'Admissions, beds and billing for hospitals.', highlights: ['Beds and admissions', 'Encounters and notes', 'Hospital billing'] },
};

export const ENGINE_COPY = {
  food: { icon: 'restaurant', title: 'Food & drink', text: 'Restaurants, pubs, cafés, juice bars and fast food: tables, kitchens, tabs and fast counters.' },
  retail: { icon: 'supermarket', title: 'Retail', text: 'Supermarkets and specialist stores: barcodes, scales, stock, promotions and branches.' },
  special: { icon: 'hotel', title: 'Hospitality & wholesale', text: 'Hotels and liquor wholesalers: rooms and folios, licences, routes and deliveries.' },
  health: { icon: 'clinic', title: 'Healthcare', text: 'Clinics and hospitals: patient data kept in a separate, encrypted health database.' },
};

export const ENGINE_ORDER = ['food', 'retail', 'special', 'health'];

export const PLATFORMS = Object.values(BUSINESS_TYPES).map((t) => {
  const copy = COPY[t.slug] || { icon: 'clinic', tagline: '', highlights: [] };
  return {
    key: t.key, slug: t.slug, name: t.name, engine: t.engine, engineName: ENGINES[t.engine]?.name || t.engine,
    ...copy, status: statusOf(t.slug),
    modules: t.modules.map((m) => MODULES[m]?.name).filter(Boolean),
  };
});

export const platformsByEngine = (engine) => PLATFORMS.filter((p) => p.engine === engine);
export const platformsByStatus = (status) => PLATFORMS.filter((p) => p.status === status);
export const engineStatus = (engine) => {
  const list = platformsByEngine(engine);
  if (list.some((p) => p.status === S.LIVE)) return S.LIVE;
  if (list.some((p) => p.status === S.DEV)) return S.DEV;
  return S.SOON;
};
