/** New retail business defaults: departments by type (Abacco retail engine). */
const DEPARTMENTS = {
  SUPERMARKET: [['Fruits & Vegetables', '#16A34A'], ['Dairy & Eggs', '#0EA5E9'], ['Bakery', '#CA8A04'], ['Beverages', '#2563EB'], ['Snacks', '#F97316'], ['Staples', '#A16207'], ['Frozen', '#06B6D4'], ['Household', '#7C3AED'], ['Personal care', '#DB2777']],
  HARDWARE_STORE: [['Tools', '#4682B4'], ['Fasteners', '#64748B'], ['Plumbing', '#0EA5E9'], ['Electrical', '#EAB308'], ['Paint', '#DB2777'], ['Garden', '#16A34A']],
  SPORTS_STORE: [['Cricket', '#1E3A8A'], ['Football', '#16A34A'], ['Racquet sports', '#F97316'], ['Fitness', '#DC2626'], ['Apparel', '#7C3AED'], ['Footwear', '#0F172A']],
  FRUITS_VEGGIES: [['Fruits', '#F97316'], ['Vegetables', '#16A34A'], ['Leafy greens', '#15803D'], ['Herbs', '#65A30D'], ['Exotic', '#DB2777']],
};

/**
 * US grocery fees: container deposits (CRV / bottle bill states) and a checkout bag fee, as untaxed service items.
 * A product links its deposit with attributes.depositProductId (× attributes.depositUnits containers); the till adds
 * the deposit line by itself. Amounts differ by state: owners edit the prices or switch the items off.
 */
export const US_GROCERY_FEES = [
  { sku: 'DEP05', name: 'Bottle deposit 5¢', priceCents: 5, role: 'deposit' },
  { sku: 'DEP10', name: 'Bottle deposit 10¢', priceCents: 10, role: 'deposit' },
  { sku: 'BAGFEE', name: 'Bag fee', priceCents: 10, role: 'fee' },
];

/** Creates the fee items (and an empty "No tax" group for them). Returns { sku → product id }. */
export async function createGroceryFees(tx, { accountId, businessId }) {
  const noTax = await tx.taxGroup.findFirst({ where: { businessId, name: 'No tax' } })
    || await tx.taxGroup.create({ data: { accountId, businessId, name: 'No tax' } });
  const ids = {};
  for (const f of US_GROCERY_FEES) {
    const p = await tx.product.create({ data: { accountId, businessId, kind: 'SERVICE', name: f.name, sku: f.sku, priceCents: f.priceCents, taxGroupId: noTax.id, trackStock: false, attributes: { role: f.role }, sortOrder: 900 } });
    ids[f.sku] = p.id;
  }
  return ids;
}

export async function provisionRetail(tx, { accountId, business, type }) {
  let i = 0;
  for (const [name, color] of DEPARTMENTS[type.key] || []) await tx.category.create({ data: { accountId, businessId: business.id, name, color, sortOrder: i++ } });
  await tx.unit.createMany({ data: [['kg', 'Kilogram'], ['g', 'Gram'], ['lb', 'Pound'], ['l', 'Litre'], ['each', 'Each'], ['m', 'Metre']].map(([code, name]) => ({ accountId, businessId: business.id, code, name })) , skipDuplicates: true });
  if (type.tenders?.includes('EBT') && business.currency === 'USD') await createGroceryFees(tx, { accountId, businessId: business.id });
}
