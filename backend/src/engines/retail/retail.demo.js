import { gs1CheckDigit } from '../../shared/utils/barcode.js';
import { US_GROCERY_FEES } from './retail.provisioning.js';

/** Demo catalogues for retail types (development / staging seed only). EAN-13 codes get valid check digits. */
const SNAP = { snap: true };
const ean = (n) => { const base = `20${String(n).padStart(10, '0')}`; return `${base}${gs1CheckDigit(base)}`; };

async function seedCatalog(tx, c, items, { weightUnit = 'kg' } = {}) {
  const s = { accountId: c.accountId, businessId: c.businessId };
  // Fee items made at provisioning (US grocery): resolve opts.deposit ('DEP05') to the product id.
  const fees = new Map((await tx.product.findMany({ where: { businessId: c.businessId, sku: { in: US_GROCERY_FEES.map((f) => f.sku) } }, select: { id: true, sku: true } })).map((f) => [f.sku, f.id]));
  const cats = new Map((await tx.category.findMany({ where: { businessId: c.businessId } })).map((x) => [x.name, x.id]));
  let n = 1;
  for (const [cat, name, priceCents, costCents, opts = {}] of items) {
    const p = await tx.product.create({ data: { ...s, categoryId: cats.get(cat) ?? null, kind: 'GOODS', name, priceCents, costCents, sku: opts.sku || `SKU${String(n).padStart(4, '0')}`, barcode: opts.weight ? null : ean(n), plu: opts.plu ?? null, unit: opts.unit || (opts.weight ? weightUnit : 'each'), ageRestricted: opts.age ?? null, soldByWeight: !!opts.weight, isQuickKey: !!opts.quick, lowStockThreshold: opts.low ?? 5, reorderQty: 24, sortOrder: n, attributes: { ...(opts.attrs || {}), ...(opts.deposit && fees.get(opts.deposit) ? { depositProductId: fees.get(opts.deposit), depositUnits: opts.depositUnits || 1 } : {}) } } });
    const qty = opts.qty ?? (opts.weight ? 40 : 36);
    await tx.stockLevel.create({ data: { ...s, productId: p.id, variantKey: '', quantity: qty, avgCostCents: costCents } });
    await tx.stockMovement.create({ data: { ...s, productId: p.id, variantKey: '', type: 'opening', quantity: qty, balanceAfter: qty, unitCostCents: costCents, reason: 'Demo opening stock' } });
    for (const [vName, vPrice, vAttrs] of opts.variants || []) await tx.productVariant.create({ data: { ...s, productId: p.id, name: vName, priceCents: vPrice, costCents, sku: `${p.sku}-${vName}`.replace(/\s+/g, ''), attributes: vAttrs || {} } });
    n += 1;
  }
  const sup = await tx.supplier.create({ data: { ...s, name: 'Metro Wholesale', contactName: 'Accounts', phone: '+1 555 0100', paymentTerms: 'Net 30' } });
  void sup;
}

export const RETAIL_DEMO = {
  // US demo: prices per lb, SNAP/WIC flags, container deposits, an age-restricted item (beer, 21+).
  SUPERMARKET: (tx, c) => seedCatalog(tx, c, [
    ['Fruits & Vegetables', 'Bananas', 69, 35, { weight: true, plu: '4011', quick: true, attrs: { ...SNAP, wic: true, origin: 'Ecuador' } }], ['Fruits & Vegetables', 'Tomatoes', 249, 120, { weight: true, plu: '4087', quick: true, attrs: { ...SNAP, wic: true, origin: 'USA', local: true } }], ['Fruits & Vegetables', 'Red Apples', 299, 150, { weight: true, plu: '4016', attrs: { ...SNAP, wic: true, origin: 'USA', organic: true } }], ['Fruits & Vegetables', 'Onions', 129, 60, { weight: true, plu: '4093', quick: true, attrs: { ...SNAP, origin: 'USA' } }],
    ['Dairy & Eggs', 'Whole Milk 1 gal', 429, 300, { quick: true, attrs: { ...SNAP, wic: true } }], ['Dairy & Eggs', 'Large Eggs (12)', 349, 220, { attrs: { ...SNAP, wic: true } }], ['Dairy & Eggs', 'Greek Yogurt 32oz', 599, 380, { attrs: { ...SNAP, wic: true } }], ['Dairy & Eggs', 'Cheddar Cheese 8oz', 399, 240, { attrs: { ...SNAP, wic: true } }],
    ['Bakery', 'Sandwich Bread', 299, 150, { quick: true, attrs: { ...SNAP, wic: true } }], ['Bakery', 'Croissants (4)', 499, 250, { attrs: SNAP }],
    ['Beverages', 'Orange Juice 52oz', 449, 290, { attrs: { ...SNAP, wic: true } }], ['Beverages', 'Sparkling Water 12pk', 599, 380, { attrs: SNAP, deposit: 'DEP05', depositUnits: 12 }], ['Beverages', 'Cola 2L', 249, 140, { attrs: SNAP, deposit: 'DEP10' }],
    ['Snacks', 'Potato Chips', 399, 220, { attrs: SNAP }], ['Snacks', 'Chocolate Bar', 179, 90, { quick: true, attrs: SNAP }],
    ['Staples', 'Basmati Rice 10lb', 1599, 1100, { attrs: SNAP }], ['Staples', 'Pasta 1lb', 199, 90, { attrs: SNAP }], ['Staples', 'Olive Oil 1L', 999, 650, { attrs: SNAP }],
    ['Frozen', 'Frozen Pizza', 699, 420, { attrs: SNAP }], ['Household', 'Dish Soap', 349, 180], ['Household', 'Paper Towels 6pk', 899, 560], ['Personal care', 'Toothpaste', 299, 150, { low: 8 }],
    ['Beverages', 'Light Beer 6pk', 899, 560, { age: 21, deposit: 'DEP05', depositUnits: 6, attrs: { aisle: '7' } }],
  ], { weightUnit: c.business?.currency === 'USD' ? 'lb' : 'kg' }).then(() => seedDeals(tx, c)),
  HARDWARE_STORE: (tx, c) => seedCatalog(tx, c, [
    ['Tools', 'Claw Hammer 16oz', 1899, 1100, { quick: true }], ['Tools', 'Cordless Drill 20V', 8999, 6000], ['Tools', 'Tape Measure 25ft', 1299, 700],
    ['Fasteners', 'Wood Screws #8 (100)', 699, 300, { quick: true }], ['Fasteners', 'Drywall Anchors (50)', 599, 250],
    ['Plumbing', 'PVC Pipe 1/2in 10ft', 499, 280], ['Electrical', 'LED Bulb 60W (4pk)', 1199, 650], ['Paint', 'Interior Paint 1 gal', 3499, 2200, { variants: [['White', 3499], ['Grey', 3499], ['Blue', 3699]] }],
    ['Garden', 'Garden Hose 50ft', 2999, 1800], ['Fasteners', 'Rope (per metre)', 99, 40, { weight: true, unit: 'm' }],
    ['Electrical', 'Romex 12/2 Cable (per ft)', 89, 45, { weight: true, unit: 'ft' }], ['Fasteners', 'Common Nails 3in (loose)', 349, 180, { weight: true }],
  ], { weightUnit: c.business?.currency === 'USD' ? 'lb' : 'kg' }).then(() => seedContractor(tx, c)),
  SPORTS_STORE: (tx, c) => seedCatalog(tx, c, [
    ['Cricket', 'English Willow Bat', 14999, 9000, { variants: [['SH', 14999], ['Harrow', 13999]] }], ['Cricket', 'Leather Ball', 1999, 900, { quick: true }],
    ['Football', 'Match Football Size 5', 2999, 1600, { quick: true }], ['Racquet sports', 'Badminton Racquet', 4999, 2800], ['Racquet sports', 'Shuttlecocks (6)', 1499, 700],
    ['Fitness', 'Yoga Mat', 2499, 1200], ['Fitness', 'Dumbbell 5kg', 2999, 1700],
    ['Apparel', 'Training T-Shirt', 1999, 800, { variants: [['S', 1999, { size: 'S' }], ['M', 1999, { size: 'M' }], ['L', 1999, { size: 'L' }], ['XL', 2199, { size: 'XL' }]] }], ['Footwear', 'Running Shoes', 8999, 5000, { variants: [['8', 8999, { size: 8 }], ['9', 8999, { size: 9 }], ['10', 8999, { size: 10 }]] }],
  ]),
  FRUITS_VEGGIES: (tx, c) => seedCatalog(tx, c, [
    ['Fruits', 'Bananas', 69, 35, { weight: true, plu: '4011', quick: true }], ['Fruits', 'Mangoes (Alphonso)', 499, 300, { weight: true, plu: '4959', quick: true }], ['Fruits', 'Oranges', 199, 110, { weight: true, plu: '4012' }], ['Fruits', 'Grapes (green)', 349, 200, { weight: true, plu: '4022' }],
    ['Vegetables', 'Potatoes', 99, 45, { weight: true, plu: '4072', quick: true }], ['Vegetables', 'Onions', 129, 60, { weight: true, plu: '4093', quick: true }], ['Vegetables', 'Carrots', 149, 70, { weight: true, plu: '4562' }],
    ['Leafy greens', 'Spinach bunch', 199, 90, { quick: true }], ['Herbs', 'Coriander bunch', 99, 40], ['Exotic', 'Avocado', 149, 80],
  ]),
};

/** Demo contractor on trade terms (hardware store): 10% off list, 30-day terms, $2,000 credit limit. */
async function seedContractor(tx, c) {
  const base = { accountId: c.accountId, businessId: c.businessId };
  const customer = await tx.customer.create({ data: { ...base, name: 'Rivera Construction', company: 'Rivera Construction LLC', phone: '+1 555 0142', email: 'accounts@rivera.example', creditLimitCents: 200000, priceTier: 'trade', tags: ['contractor'] } });
  await tx.retailTradeAccount.create({ data: { ...base, customerId: customer.id, discountPercent: 10, termsDays: 30, contactName: 'Ana Rivera', notes: 'Site deliveries Tue / Thu' } });
}

/** Demo deals so the Promotions screen and the till show something on day one (one of each type, two coupons). */
async function seedDeals(tx, c) {
  const ids = Object.fromEntries((await tx.product.findMany({ where: { businessId: c.businessId }, select: { id: true, name: true } })).map((p) => [p.name, p.id]));
  const base = { accountId: c.accountId, businessId: c.businessId };
  const deals = [
    { name: 'Orange juice sale', type: 'TPR', productIds: [ids['Orange Juice 52oz']], priceCents: 399 },
    { name: 'Frozen pizza buy 1 get 1 free', type: 'BOGO', productIds: [ids['Frozen Pizza']], buyQty: 1, getQty: 1, percentOff: 100 },
    { name: 'Yogurt & cheese any 2 for $8', type: 'MIX_MATCH', productIds: [ids['Greek Yogurt 32oz'], ids['Cheddar Cheese 8oz']], buyQty: 2, priceCents: 800 },
    { name: 'Member croissants', type: 'MEMBER', productIds: [ids['Croissants (4)']], priceCents: 399 },
  ];
  for (const d of deals) if (d.productIds.every(Boolean)) await tx.promotion.create({ data: { ...base, ...d } });
  await tx.promoCoupon.create({ data: { ...base, code: 'WELCOME5', name: '$5 off a $25 shop', type: 'FLAT', value: 500, minSpendCents: 2500 } });
  await tx.promoCoupon.create({ data: { ...base, code: 'SAVE10', name: '10% off', type: 'PERCENT', value: 10, maxUses: 100 } });
}
