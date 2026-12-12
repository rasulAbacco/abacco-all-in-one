/**
 * The 15 business platforms. Configuration, not code: each platform is an engine + modules + theme.
 * Pure data (no imports) — copied verbatim to frontend/src/shared/config by scripts/sync-shared.js.
 * launch: 'full' = live, open for sign-up and new businesses; 'basic' = coming soon (shown, but cannot be chosen).
 * pickupScreen (food engine): which counter orders get a short daily order number and show on the customer
 * order-status screen (Preparing → Ready, with a chime and a spoken call-out): orders with no table whose order type
 * is in `orderTypes`, or that came in through one of `channels` (e.g. the self-order kiosk). Delivery never shows.
 * comboDeals (food engine): combo / meal deals with choice slots (Juice center, Fast food).
 */
export const ENGINES = {
  food: { key: 'food', name: 'Food & drink' },
  retail: { key: 'retail', name: 'Retail' },
  health: { key: 'health', name: 'Healthcare' },
  special: { key: 'special', name: 'Special' },
};

const CORE_DEFAULTS = ['dashboard', 'catalog', 'customers', 'orders', 'payments', 'billing', 'tax', 'cash', 'reports', 'staff', 'timeClock', 'expenses', 'notifications', 'audit', 'devices', 'files', 'importExport'];

export const BUSINESS_TYPES = {
  RESTAURANT: {
    key: 'RESTAURANT', slug: 'restaurant', engine: 'food', name: 'Restaurant', launch: 'full',
    theme: { primary: '#EA580C', accent: '#3FA34D', sidebar: 'light' }, posMode: 'restaurant',
    labels: { products: 'Menu', product: 'Menu item', customers: 'Guests' },
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'crm', 'loyalty', 'houseAccounts', 'tables', 'kds', 'reservations', 'recipes', 'waste', 'delivery', 'kiosk', 'shifts', 'foodSafety'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'WAITER', 'CHEF', 'STOCK_CLERK'],
    orderTypes: ['DINE_IN', 'TAKEAWAY', 'DELIVERY'],
    // Takeaway and self-order kiosk orders get a daily order number and show on the pickup screen; table orders never do.
    pickupScreen: { orderTypes: ['TAKEAWAY', 'PICKUP'], channels: ['kiosk'] },
  },
  PUB_BAR: {
    key: 'PUB_BAR', slug: 'pub-bar', engine: 'food', name: 'Pub & Bar', launch: 'full',
    theme: { primary: '#CA8A04', accent: '#CA8A04', sidebar: 'dark' }, posMode: 'restaurant',
    labels: { products: 'Drinks & menu', product: 'Item', customers: 'Guests', foodSettings: 'Bar settings', foodReports: 'Bar & kitchen reports' },
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'tables', 'kds', 'tabs', 'ageCheck', 'recipes', 'waste'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'BARTENDER', 'WAITER', 'CASHIER'],
    orderTypes: ['TAB', 'DINE_IN', 'TAKEAWAY'],
    // Bar service (food engine): the bar till with a tab rail (open / hold / close, limits, "same again"), happy-hour
    // prices locked per drink when ordered, and stock by measure (bottles and kegs in ml, pours, kegs on tap, counts).
    // Tables, the bar / kitchen KDS and billing are the shared food-engine screens.
    barService: { tabs: true, tabLimits: true, happyHour: true, measures: true },
    // Food to take away gets an order number and is called on the pickup screen (tabs and tables never are).
    pickupScreen: { orderTypes: ['TAKEAWAY'] },
  },
  COFFEE_SHOP: {
    key: 'COFFEE_SHOP', slug: 'coffee-shop', engine: 'food', name: 'Coffee shop', launch: 'full',
    theme: { primary: '#7C4A2D', accent: '#7C4A2D', sidebar: 'brown' }, posMode: 'counter',
    labels: { products: 'Menu', product: 'Drink / item', customers: 'Customers', foodSettings: 'Café settings', foodReports: 'Menu & sales reports' },
    modules: [...CORE_DEFAULTS, 'inventory', 'kds', 'recipes', 'loyalty', 'production', 'waste'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'BARISTA', 'CASHIER'],
    orderTypes: ['TAKEAWAY', 'DINE_IN', 'PICKUP'],
    // Counter service (food engine): pay first, a call number + name on every order, pickup board, cup labels,
    // the customer's usual, a tip prompt and a stamp card. Other counter platforms can switch these on later.
    counterService: { callNumbers: true, pickupBoard: true, cupLabels: true, usual: true, tipPrompt: true, stamps: { required: 9 } },
    pickupScreen: { orderTypes: ['TAKEAWAY', 'DINE_IN', 'PICKUP', 'COUNTER'], channels: ['kiosk'] },
  },
  JUICE_CENTER: {
    key: 'JUICE_CENTER', slug: 'juice-center', engine: 'food', name: 'Juice center', launch: 'full',
    theme: { primary: '#16A34A', accent: '#16A34A', sidebar: 'light' }, posMode: 'counter',
    labels: { products: 'Menu', product: 'Juice / item', customers: 'Customers', foodSettings: 'Juice bar settings', foodReports: 'Menu & sales reports', counterReports: 'Counter reports' },
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'kds', 'recipes', 'loyalty', 'foodSafety', 'production', 'waste'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'JUICER', 'CASHIER'],
    orderTypes: ['TAKEAWAY', 'PICKUP', 'DINE_IN'],
    // Counter service as in the Coffee shop (pay first, call numbers, pickup board, cup labels, the usual, tip prompt,
    // stamp card), plus juice service: fresh produce stocked by weight with use-by batches and waste by reason
    // (juices take fruit off stock through their recipe per size), and combo deals with choice slots.
    counterService: { callNumbers: true, pickupBoard: true, cupLabels: true, usual: true, tipPrompt: true, stamps: { required: 9 } },
    juiceService: { produce: true, combos: true },
    comboDeals: true,
    pickupScreen: { orderTypes: ['TAKEAWAY', 'DINE_IN', 'PICKUP', 'COUNTER'], channels: ['kiosk'] },
  },
  FAST_FOOD: {
    key: 'FAST_FOOD', slug: 'fast-food', engine: 'food', name: 'Fast food', launch: 'full',
    theme: { primary: '#DC2626', accent: '#F59E0B', sidebar: 'light' }, posMode: 'counter',
    labels: { products: 'Menu', product: 'Menu item', customers: 'Customers', foodSettings: 'Store settings', foodReports: 'Menu & sales reports', counterReports: 'Counter reports', callName: 'Name for the order (optional)', emptyTicket: 'Tap an item or a meal deal to start the order.' },
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'kds', 'recipes', 'loyalty', 'waste', 'kiosk', 'foodSafety', 'shifts'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'CREW', 'CHEF', 'STOCK_CLERK'],
    orderTypes: ['TAKEAWAY', 'DINE_IN', 'PICKUP'],
    // Fast food runs on the counter-service till shared with the Coffee shop (pay first, order number + optional name,
    // repeat order), meal deals from the combo builder (Juice center), the kitchen display, the self-order kiosk and the
    // pickup screen: every counter and kiosk order is called by its daily number when the kitchen bumps it.
    counterService: { callNumbers: true, pickupBoard: true, usual: true },
    comboDeals: true,
    pickupScreen: { orderTypes: ['TAKEAWAY', 'DINE_IN', 'PICKUP', 'COUNTER'], channels: ['kiosk'] },
  },
  SUPERMARKET: {
    key: 'SUPERMARKET', slug: 'supermarket', engine: 'retail', name: 'Supermarket', launch: 'full',
    theme: { primary: '#2563EB', accent: '#FF7B29', sidebar: 'light' }, posMode: 'retail',
    labels: { products: 'Products', product: 'Product', customers: 'Customers' },
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'barcode', 'scale', 'returns', 'crm', 'loyalty', 'houseAccounts', 'batches', 'priceLabels', 'picking', 'produce', 'shifts', 'promotions', 'advancedReports', 'integrations', 'multiBranch'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'STOCK_CLERK'],
    orderTypes: ['COUNTER'], tenders: ['EBT'],
  },
  HARDWARE_STORE: {
    key: 'HARDWARE_STORE', slug: 'hardware-store', engine: 'retail', name: 'Hardware store', launch: 'full',
    theme: { primary: '#4682B4', accent: '#4682B4', sidebar: 'steel' }, posMode: 'retail',
    labels: { products: 'Products', product: 'Product', customers: 'Customers & contractors' },
    // Trade counter: cut-to-length / by-weight items (cable by the metre, nails by the kg), contractor accounts with
    // trade prices, credit limits and terms, and quotes that turn into invoices.
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'barcode', 'scale', 'returns', 'crm', 'houseAccounts', 'tradeAccounts', 'quotes', 'serviceJobs', 'promotions'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'STOCK_CLERK'],
    orderTypes: ['COUNTER'],
  },
  SPORTS_STORE: {
    key: 'SPORTS_STORE', slug: 'sports-store', engine: 'retail', name: 'Sports store', launch: 'basic',
    theme: { primary: '#1E3A8A', accent: '#3B82F6', sidebar: 'navy' }, posMode: 'retail',
    labels: { products: 'Products', product: 'Product', customers: 'Customers & teams' },
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'barcode', 'returns', 'serviceJobs', 'tradeIns', 'loyalty', 'promotions'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'STOCK_CLERK'],
    orderTypes: ['COUNTER'],
  },
  FRUITS_VEGGIES: {
    key: 'FRUITS_VEGGIES', slug: 'fruits-veggies', engine: 'retail', name: 'Fruits & veggies', launch: 'basic',
    theme: { primary: '#166534', accent: '#16A34A', sidebar: 'green' }, posMode: 'retail',
    labels: { products: 'Produce', product: 'Produce item', customers: 'Customers' },
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'barcode', 'scale', 'returns', 'produce', 'batches', 'promotions'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'STOCK_CLERK'],
    orderTypes: ['COUNTER'], tenders: ['EBT'],
  },
  DENTAL_CLINIC: {
    key: 'DENTAL_CLINIC', slug: 'dental-clinic', engine: 'health', name: 'Dental clinic', launch: 'basic',
    theme: { primary: '#0D9488', accent: '#0D9488', sidebar: 'teal' }, posMode: 'none',
    labels: { products: 'Services', product: 'Service', customers: 'Patients' },
    modules: ['dashboard', 'notifications', 'audit', 'reports', 'staff', 'timeClock', 'expenses', 'devices', 'files', 'patients', 'appointments', 'encounters', 'clinicalNotes', 'treatmentPlans', 'toothChart', 'consent', 'healthBilling', 'healthCompliance'],
    roles: ['OWNER', 'ADMIN', 'PROVIDER', 'NURSE', 'RECEPTIONIST', 'BILLING_CLERK'],
    orderTypes: [],
  },
  SKIN_CLINIC: {
    key: 'SKIN_CLINIC', slug: 'skin-clinic', engine: 'health', name: 'Skin & cosmetic clinic', launch: 'basic',
    theme: { primary: '#E11D48', accent: '#E11D48', sidebar: 'light' }, posMode: 'none',
    labels: { products: 'Treatments', product: 'Treatment', customers: 'Patients' },
    modules: ['dashboard', 'notifications', 'audit', 'reports', 'staff', 'timeClock', 'expenses', 'devices', 'files', 'patients', 'appointments', 'encounters', 'clinicalNotes', 'treatmentPlans', 'injectables', 'consent', 'healthBilling', 'healthCompliance'],
    roles: ['OWNER', 'ADMIN', 'PROVIDER', 'NURSE', 'RECEPTIONIST', 'BILLING_CLERK'],
    orderTypes: [],
  },
  GENERAL_CLINIC: {
    key: 'GENERAL_CLINIC', slug: 'general-clinic', engine: 'health', name: 'General clinic', launch: 'basic',
    theme: { primary: '#0284C7', accent: '#0EA5E9', sidebar: 'blue' }, posMode: 'none',
    labels: { products: 'Services', product: 'Service', customers: 'Patients' },
    modules: ['dashboard', 'notifications', 'audit', 'reports', 'staff', 'timeClock', 'expenses', 'devices', 'files', 'patients', 'appointments', 'encounters', 'clinicalNotes', 'labResults', 'consent', 'healthBilling', 'healthCompliance'],
    roles: ['OWNER', 'ADMIN', 'PROVIDER', 'NURSE', 'RECEPTIONIST', 'BILLING_CLERK'],
    orderTypes: [],
  },
  HOSPITAL: {
    key: 'HOSPITAL', slug: 'hospital', engine: 'health', name: 'Hospital', launch: 'basic',
    theme: { primary: '#115E59', accent: '#14B8A6', sidebar: 'dark-teal' }, posMode: 'none',
    labels: { products: 'Services', product: 'Service', customers: 'Patients' },
    modules: ['dashboard', 'notifications', 'audit', 'reports', 'staff', 'timeClock', 'shifts', 'expenses', 'devices', 'files', 'patients', 'appointments', 'encounters', 'clinicalNotes', 'labResults', 'admissions', 'consent', 'healthBilling', 'healthCompliance'],
    roles: ['OWNER', 'ADMIN', 'PROVIDER', 'NURSE', 'RECEPTIONIST', 'BILLING_CLERK'],
    orderTypes: [],
  },
  HOTEL: {
    key: 'HOTEL', slug: 'hotel', engine: 'special', name: 'Hotel', launch: 'basic',
    theme: { primary: '#6D28D9', accent: '#7C3AED', sidebar: 'light' }, posMode: 'counter',
    labels: { products: 'Charges & extras', product: 'Charge item', customers: 'Guests' },
    modules: [...CORE_DEFAULTS, 'hotelRooms', 'hotelReservations', 'folios', 'housekeeping', 'shifts'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'FRONT_DESK', 'HOUSEKEEPER', 'CASHIER'],
    orderTypes: ['COUNTER'],
  },
  LIQUOR_WHOLESALER: {
    key: 'LIQUOR_WHOLESALER', slug: 'liquor-wholesaler', engine: 'special', name: 'Liquor wholesaler', launch: 'basic',
    theme: { primary: '#881337', accent: '#9F1239', sidebar: 'burgundy' }, posMode: 'retail',
    labels: { products: 'Products', product: 'Product', customers: 'Licensed customers' },
    modules: [...CORE_DEFAULTS, 'inventory', 'purchasing', 'barcode', 'batches', 'houseAccounts', 'returns', 'liquorLicences', 'liquorRoutes', 'liquorDeliveries', 'exciseReports'],
    roles: ['OWNER', 'ADMIN', 'MANAGER', 'SALES_REP', 'DRIVER', 'STOCK_CLERK', 'CASHIER'],
    orderTypes: ['COUNTER', 'DELIVERY'],
  },
};

export const BUSINESS_TYPE_KEYS = Object.keys(BUSINESS_TYPES);
export const bySlug = (slug) => Object.values(BUSINESS_TYPES).find((t) => t.slug === slug);
export const typesForEngine = (engine) => Object.values(BUSINESS_TYPES).filter((t) => t.engine === engine);
/** Live platforms (launch 'full'): the only ones a new customer can sign up for or add. The rest show as coming soon. */
export const isLaunched = (key) => BUSINESS_TYPES[key]?.launch === 'full';
export const LAUNCHED_TYPE_KEYS = BUSINESS_TYPE_KEYS.filter(isLaunched);
