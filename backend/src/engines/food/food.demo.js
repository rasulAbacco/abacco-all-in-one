/** Demo menus (development / staging seed only). Prices in cents. */
const scopedOf = (c) => ({ accountId: c.accountId, businessId: c.businessId });

async function seedMenu(tx, c, { categories, modifierGroups = [], ingredients = [] }) {
  const s = scopedOf(c);
  const stations = await tx.foodKitchenStation.findMany({ where: { businessId: c.businessId } });
  const st = (kind) => stations.find((x) => x.kind === kind)?.id ?? stations[0]?.id ?? null;
  const ing = {};
  for (const [name, unit, costCents, qty] of ingredients) {
    const p = await tx.product.create({ data: { ...s, kind: 'INGREDIENT', name, unit, costCents, priceCents: 0, lowStockThreshold: qty / 5 } });
    const lvl = await tx.stockLevel.create({ data: { ...s, productId: p.id, variantKey: '', quantity: qty, avgCostCents: costCents } });
    await tx.stockMovement.create({ data: { ...s, productId: p.id, variantKey: '', type: 'opening', quantity: qty, balanceAfter: qty, unitCostCents: costCents, reason: 'Demo opening stock' } });
    ing[name] = p; void lvl;
  }
  const groups = {};
  for (const g of modifierGroups) {
    groups[g.name] = await tx.modifierGroup.create({ data: { ...s, name: g.name, minSelect: g.min ?? 0, maxSelect: g.max ?? 1, modifiers: { create: g.options.map(([name, priceCents], i) => ({ ...s, name, priceCents, sortOrder: i })) } } });
  }
  let cs = 0;
  for (const cat of categories) {
    const category = await tx.category.create({ data: { ...s, name: cat.name, icon: cat.icon, color: cat.color, sortOrder: cs++ } });
    let ps = 0;
    for (const item of cat.items) {
      const [name, priceCents, opts = {}] = item;
      const p = await tx.product.create({ data: { ...s, categoryId: category.id, kind: opts.kind || 'MENU_ITEM', name, priceCents, costCents: opts.cost ?? Math.round(priceCents * 0.3), shortCode: opts.code, isQuickKey: !!opts.quick, ageRestricted: opts.age ?? null, stationId: st(opts.station || cat.station || 'kitchen'), trackStock: opts.kind === 'GOODS', sortOrder: ps++, attributes: opts.attributes || {}, prepMinutes: opts.prep ?? null } });
      if (opts.kind === 'GOODS') await tx.stockLevel.create({ data: { ...s, productId: p.id, variantKey: '', quantity: 48, avgCostCents: opts.cost ?? Math.round(priceCents * 0.4) } });
      for (const [vName, vPrice] of opts.variants || []) await tx.productVariant.create({ data: { ...s, productId: p.id, name: vName, priceCents: vPrice } });
      let gs = 0;
      for (const gName of opts.groups || []) await tx.productModifierGroup.create({ data: { ...s, productId: p.id, groupId: groups[gName].id, sortOrder: gs++ } });
      if (opts.recipe) await tx.foodRecipe.create({ data: { ...s, productId: p.id, yieldQty: 1, lines: { create: opts.recipe.map(([iName, q]) => ({ ...s, ingredientProductId: ing[iName].id, quantity: q, unit: ing[iName].unit })) } } });
    }
  }
}

export const FOOD_DEMO = {
  RESTAURANT: (tx, c) => seedMenu(tx, c, {
    ingredients: [['Chicken', 'kg', 900, 40], ['Basmati rice', 'kg', 300, 50], ['Paneer', 'kg', 1100, 15], ['Flour', 'kg', 120, 50], ['Tomato', 'kg', 250, 30], ['Cream', 'l', 500, 20], ['Onion', 'kg', 150, 40]],
    modifierGroups: [{ name: 'Spice level', min: 1, max: 1, options: [['Mild', 0], ['Medium', 0], ['Hot', 0]] }, { name: 'Add-ons', min: 0, max: 3, options: [['Extra cheese', 150], ['Extra gravy', 100], ['Raita', 200]] }],
    categories: [
      { name: 'Starters', icon: 'flame', color: '#F97316', items: [['Paneer Tikka', 1099, { code: 'PT', quick: true, groups: ['Spice level'], recipe: [['Paneer', 0.2], ['Onion', 0.05]] }], ['Chicken 65', 1199, { code: 'C65', quick: true, groups: ['Spice level'], recipe: [['Chicken', 0.25]] }], ['Veg Samosa (2)', 599, { code: 'SAM' }]] },
      { name: 'Mains', icon: 'utensils', color: '#3FA34D', items: [['Butter Chicken', 1599, { code: 'BC', quick: true, groups: ['Spice level', 'Add-ons'], recipe: [['Chicken', 0.25], ['Cream', 0.05], ['Tomato', 0.1]] }], ['Paneer Butter Masala', 1399, { code: 'PBM', groups: ['Spice level', 'Add-ons'], recipe: [['Paneer', 0.2], ['Cream', 0.05], ['Tomato', 0.1]] }], ['Dal Makhani', 1199, { code: 'DM', groups: ['Add-ons'] }]] },
      { name: 'Biryani', icon: 'bowl', color: '#CA8A04', items: [['Chicken Biryani', 1499, { code: 'CB', quick: true, groups: ['Spice level', 'Add-ons'], variants: [['Regular', 1499], ['Family', 2899]], recipe: [['Chicken', 0.25], ['Basmati rice', 0.2], ['Onion', 0.05]] }], ['Veg Biryani', 1299, { code: 'VB', groups: ['Spice level'], recipe: [['Basmati rice', 0.2]] }]] },
      { name: 'Breads', icon: 'wheat', color: '#A16207', items: [['Butter Naan', 349, { code: 'BN', quick: true, recipe: [['Flour', 0.1]] }], ['Garlic Naan', 399, { code: 'GN', recipe: [['Flour', 0.1]] }], ['Tandoori Roti', 249, { code: 'TR', recipe: [['Flour', 0.08]] }]] },
      { name: 'Desserts', icon: 'ice-cream', color: '#DB2777', items: [['Gulab Jamun', 599, { code: 'GJ' }], ['Rasmalai', 699, { code: 'RM' }]] },
      { name: 'Beverages', icon: 'cup', color: '#2563EB', station: 'bar', items: [['Mango Lassi', 499, { code: 'ML', quick: true }], ['Masala Chai', 299, { code: 'MC' }], ['Bottled Water', 199, { kind: 'GOODS', cost: 60 }], ['Soft Drink', 299, { kind: 'GOODS', cost: 90 }]] },
    ],
  }),
  PUB_BAR: (tx, c) => seedMenu(tx, c, {
    modifierGroups: [{ name: 'Mixer', min: 0, max: 1, options: [['Soda', 0], ['Tonic', 100], ['Cola', 100]] }],
    categories: [
      { name: 'Draught beer', icon: 'beer', color: '#CA8A04', station: 'bar', items: [['House Lager', 699, { age: 21, quick: true, variants: [['Half pint', 449], ['Pint', 699]] }], ['IPA', 799, { age: 21, variants: [['Half pint', 499], ['Pint', 799]] }], ['Stout', 799, { age: 21 }]] },
      { name: 'Spirits & cocktails', icon: 'glass', color: '#7C3AED', station: 'bar', items: [['Whisky (single)', 899, { age: 21, groups: ['Mixer'] }], ['Gin & Tonic', 1099, { age: 21, quick: true }], ['Margarita', 1199, { age: 21 }], ['Mojito', 1099, { age: 21 }]] },
      { name: 'Bar bites', icon: 'flame', color: '#F97316', items: [['Loaded Nachos', 1099, { quick: true }], ['Chicken Wings (8)', 1299], ['Fries', 599]] },
      { name: 'Soft drinks', icon: 'cup', color: '#2563EB', station: 'bar', items: [['Soda', 299, { kind: 'GOODS', cost: 80 }], ['Juice', 399, { kind: 'GOODS', cost: 120 }]] },
    ],
  }),
  COFFEE_SHOP: (tx, c) => seedMenu(tx, c, {
    ingredients: [['Espresso beans', 'kg', 2400, 10], ['Milk', 'l', 120, 40], ['Oat milk', 'l', 300, 12]],
    modifierGroups: [{ name: 'Milk', min: 0, max: 1, options: [['Whole milk', 0], ['Oat milk', 75], ['Almond milk', 75]] }, { name: 'Extras', min: 0, max: 3, options: [['Extra shot', 90], ['Vanilla syrup', 60], ['Caramel syrup', 60]] }],
    categories: [
      { name: 'Espresso bar', icon: 'coffee', color: '#7C4A2D', station: 'barista', items: [['Espresso', 299, { quick: true, recipe: [['Espresso beans', 0.018]] }], ['Americano', 349, { quick: true, variants: [['Small', 349], ['Large', 429]], recipe: [['Espresso beans', 0.018]] }], ['Cappuccino', 449, { quick: true, groups: ['Milk', 'Extras'], variants: [['Small', 449], ['Medium', 499], ['Large', 549]], recipe: [['Espresso beans', 0.018], ['Milk', 0.15]] }], ['Latte', 479, { groups: ['Milk', 'Extras'], variants: [['Small', 479], ['Large', 579]], recipe: [['Espresso beans', 0.018], ['Milk', 0.2]] }]] },
      { name: 'Tea & more', icon: 'cup', color: '#16A34A', station: 'barista', items: [['Chai Latte', 449, { groups: ['Milk'] }], ['Hot Chocolate', 429, { groups: ['Milk'] }]] },
      { name: 'Bakery', icon: 'croissant', color: '#CA8A04', items: [['Butter Croissant', 349, { kind: 'GOODS', quick: true, cost: 120 }], ['Blueberry Muffin', 329, { kind: 'GOODS', cost: 110 }], ['Banana Bread', 379, { kind: 'GOODS', cost: 130 }]] },
    ],
  }),
  JUICE_CENTER: (tx, c) => seedMenu(tx, c, {
    ingredients: [['Orange', 'kg', 180, 60], ['Carrot', 'kg', 120, 40], ['Apple', 'kg', 220, 40], ['Spinach', 'kg', 400, 10], ['Ginger', 'kg', 600, 5]],
    modifierGroups: [{ name: 'Boosters', min: 0, max: 2, options: [['Chia seeds', 75], ['Protein', 150], ['Ginger shot', 100]] }],
    categories: [
      { name: 'Fresh juices', icon: 'citrus', color: '#16A34A', station: 'juice', items: [['Fresh Orange', 499, { quick: true, groups: ['Boosters'], variants: [['Regular', 499], ['Large', 649]], recipe: [['Orange', 0.6]] }], ['ABC (Apple Beet Carrot)', 549, { quick: true, groups: ['Boosters'], recipe: [['Apple', 0.3], ['Carrot', 0.3]] }], ['Green Detox', 599, { groups: ['Boosters'], recipe: [['Spinach', 0.1], ['Apple', 0.3], ['Ginger', 0.02]] }]] },
      { name: 'Smoothies', icon: 'blender', color: '#DB2777', station: 'juice', items: [['Berry Blast', 649, { quick: true, groups: ['Boosters'] }], ['Mango Tango', 599, { groups: ['Boosters'] }]] },
      { name: 'Cold-pressed bottles', icon: 'bottle', color: '#0EA5E9', items: [['Cold-pressed OJ 350ml', 699, { kind: 'GOODS', cost: 250 }]] },
    ],
  }),
};
