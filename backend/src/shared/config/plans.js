/** Seeded plans (Blueprint 4.15 draft prices, editable in Platform Admin). Prices in cents. */
const ESSENTIAL = ['dashboard', 'catalog', 'customers', 'orders', 'payments', 'billing', 'tax', 'cash', 'reports', 'staff', 'timeClock', 'notifications', 'audit', 'devices', 'files', 'importExport', 'expenses'];

export const SEED_PLANS = [
  { key: 'trial', name: 'Free trial (14 days)', engines: ['food', 'retail', 'health', 'special'], monthlyPriceCents: 0, yearlyPriceCents: 0, trialDays: 14, isTrial: true, modules: ['*'], maxUsers: 10, maxBranches: 1, maxDevices: 3, maxStorageMb: 1024, sortOrder: 0 },
  { key: 'food-starter', name: 'Food Starter', engines: ['food'], monthlyPriceCents: 4900, yearlyPriceCents: 49000, modules: [...ESSENTIAL, 'tables', 'kds'], maxUsers: 5, maxBranches: 1, maxDevices: 2, sortOrder: 10 },
  { key: 'food-pro', name: 'Food Pro', engines: ['food'], monthlyPriceCents: 8900, yearlyPriceCents: 89000, modules: [...ESSENTIAL, 'tables', 'kds', 'inventory', 'purchasing', 'recipes', 'waste', 'reservations', 'crm', 'loyalty', 'houseAccounts', 'shifts', 'tabs', 'ageCheck', 'production', 'foodSafety'], maxUsers: 15, maxBranches: 1, maxDevices: 4, sortOrder: 11 },
  { key: 'food-premium', name: 'Food Premium', engines: ['food'], monthlyPriceCents: 14900, yearlyPriceCents: 149000, modules: ['*'], maxUsers: 50, maxBranches: 5, maxDevices: 10, sortOrder: 12 },
  { key: 'retail-starter', name: 'Retail Starter', engines: ['retail'], monthlyPriceCents: 5900, yearlyPriceCents: 59000, modules: [...ESSENTIAL, 'barcode', 'scale', 'returns'], maxUsers: 5, maxBranches: 1, maxDevices: 2, sortOrder: 20 },
  { key: 'retail-pro', name: 'Retail Pro', engines: ['retail'], monthlyPriceCents: 9900, yearlyPriceCents: 99000, modules: [...ESSENTIAL, 'barcode', 'scale', 'returns', 'inventory', 'purchasing', 'batches', 'priceLabels', 'crm', 'loyalty', 'houseAccounts', 'shifts', 'serviceJobs', 'tradeIns', 'promotions', 'produce', 'picking', 'quotes', 'tradeAccounts'], maxUsers: 15, maxBranches: 1, maxDevices: 4, sortOrder: 21 },
  { key: 'retail-premium', name: 'Retail Premium', engines: ['retail'], monthlyPriceCents: 17900, yearlyPriceCents: 179000, modules: ['*'], maxUsers: 50, maxBranches: 5, maxDevices: 10, sortOrder: 22 },
  { key: 'clinic-starter', name: 'Clinic Starter', engines: ['health'], businessTypes: ['DENTAL_CLINIC', 'SKIN_CLINIC', 'GENERAL_CLINIC'], monthlyPriceCents: 12900, yearlyPriceCents: 129000, modules: ['*'], maxUsers: 6, maxBranches: 1, maxDevices: 3, sortOrder: 30 },
  { key: 'clinic-pro', name: 'Clinic Pro', engines: ['health'], businessTypes: ['DENTAL_CLINIC', 'SKIN_CLINIC', 'GENERAL_CLINIC'], monthlyPriceCents: 19900, yearlyPriceCents: 199000, modules: ['*'], maxUsers: 15, maxBranches: 2, maxDevices: 6, sortOrder: 31 },
  { key: 'hospital', name: 'Hospital (quote)', engines: ['health'], businessTypes: ['HOSPITAL'], monthlyPriceCents: 99900, yearlyPriceCents: 999000, modules: ['*'], maxUsers: 200, maxBranches: 5, maxDevices: 50, visibility: 'custom', sortOrder: 32 },
  { key: 'hotel-pro', name: 'Hotel Pro', engines: ['special'], businessTypes: ['HOTEL'], monthlyPriceCents: 5900, yearlyPriceCents: 59000, modules: ['*'], maxUsers: 20, maxBranches: 1, maxDevices: 6, sortOrder: 40 },
  { key: 'liquor-pro', name: 'Liquor Wholesale Pro', engines: ['special'], businessTypes: ['LIQUOR_WHOLESALER'], monthlyPriceCents: 34900, yearlyPriceCents: 349000, modules: ['*'], maxUsers: 30, maxBranches: 2, maxDevices: 10, sortOrder: 41 },
];

export const PLAN_STATE = { TRIAL: 'TRIAL', ACTIVE: 'ACTIVE', GRACE: 'GRACE', LIMITED: 'LIMITED', SUSPENDED: 'SUSPENDED', CANCELLED: 'CANCELLED' };
