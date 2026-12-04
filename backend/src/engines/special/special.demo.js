/** Demo data for hotel and liquor wholesaler (development / staging seed only). */
async function products(tx, c, items, stock) {
  const s = { accountId: c.accountId, businessId: c.businessId };
  const cats = new Map((await tx.category.findMany({ where: { businessId: c.businessId } })).map((x) => [x.name, x.id]));
  let n = 1;
  for (const [cat, name, priceCents, costCents, attrs = {}] of items) {
    const p = await tx.product.create({ data: { ...s, categoryId: cats.get(cat) ?? null, kind: stock ? 'GOODS' : 'SERVICE', name, priceCents, costCents, sku: `SP${String(n).padStart(4, '0')}`, trackStock: !!stock, sortOrder: n, attributes: attrs } });
    if (stock) {
      await tx.stockLevel.create({ data: { ...s, productId: p.id, variantKey: '', quantity: stock, avgCostCents: costCents } });
      await tx.stockMovement.create({ data: { ...s, productId: p.id, variantKey: '', type: 'opening', quantity: stock, balanceAfter: stock, unitCostCents: costCents, reason: 'Demo opening stock' } });
    }
    n += 1;
  }
}

export const SPECIAL_DEMO = {
  HOTEL: (tx, c) => products(tx, c, [
    ['Food & beverage', 'Breakfast buffet', 1800, 700], ['Food & beverage', 'Room service sandwich', 1400, 500],
    ['Minibar', 'Minibar water', 400, 80], ['Minibar', 'Minibar snacks', 600, 200], ['Laundry', 'Laundry (per bag)', 2500, 600],
    ['Services', 'Airport shuttle', 3500, 1500], ['Services', 'Late check-out', 4000, 0],
  ], 0),
  LIQUOR_WHOLESALER: (tx, c) => products(tx, c, [
    ['Beer', 'Lager 24x355ml case', 2899, 2100, { exciseClass: 'beer', volumeMl: 8520, abv: 4.8 }],
    ['Beer', 'IPA 24x355ml case', 3699, 2700, { exciseClass: 'beer', volumeMl: 8520, abv: 6.5 }],
    ['Wine', 'Cabernet 12x750ml case', 13200, 9600, { exciseClass: 'wine', volumeMl: 9000, abv: 13.5 }],
    ['Wine', 'Chardonnay 12x750ml case', 11400, 8200, { exciseClass: 'wine', volumeMl: 9000, abv: 13 }],
    ['Spirits', 'Vodka 12x750ml case', 15600, 11200, { exciseClass: 'spirits', volumeMl: 9000, abv: 40 }],
    ['Spirits', 'Bourbon 6x750ml case', 17400, 12600, { exciseClass: 'spirits', volumeMl: 4500, abv: 45 }],
    ['Cider & seltzer', 'Hard seltzer 24x355ml case', 3299, 2350, { exciseClass: 'cider', volumeMl: 8520, abv: 5 }],
    ['Mixers & non-alcoholic', 'Tonic water 24x200ml case', 1899, 1200],
  ], 60),
};
