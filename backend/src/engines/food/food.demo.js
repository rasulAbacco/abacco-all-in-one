/** Demo menus (development / staging seed only). Prices in cents. */
const scopedOf = (c) => ({ accountId: c.accountId, businessId: c.businessId });

async function seedMenu(tx, c, { categories, modifierGroups = [], ingredients = [] }) {
  const s = scopedOf(c);
  const stations = await tx.foodKitchenStation.findMany({ where: { businessId: c.businessId } });
  const st = (kind) => stations.find((x) => x.kind === kind)?.id ?? stations[0]?.id ?? null;
  const ing = {};
  for (const [name, unit, costCents, qty, attributes = {}] of ingredients) {
    const p = await tx.product.create({ data: { ...s, kind: 'INGREDIENT', name, unit, costCents, priceCents: 0, lowStockThreshold: qty / 5, attributes } });
    const lvl = await tx.stockLevel.create({ data: { ...s, productId: p.id, variantKey: '', quantity: qty, avgCostCents: costCents } });
    await tx.stockMovement.create({ data: { ...s, productId: p.id, variantKey: '', type: 'opening', quantity: qty, balanceAfter: qty, unitCostCents: costCents, reason: 'Demo opening stock' } });
    ing[name] = p; void lvl;
  }
  const groups = {};
  for (const g of modifierGroups) {
    groups[g.name] = await tx.modifierGroup.create({ data: { ...s, name: g.name, minSelect: g.min ?? 0, maxSelect: g.max ?? 1, modifiers: { create: g.options.map(([name, priceCents, ingName, ingQty], i) => ({ ...s, name, priceCents, sortOrder: i, ...(ingName && ing[ingName] ? { ingredientProductId: ing[ingName].id, ingredientQty: ingQty } : {}) })) } } });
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
      const recipeLines = (rows) => ({ create: rows.map(([iName, q]) => ({ ...s, ingredientProductId: ing[iName].id, quantity: q, unit: ing[iName].unit })) });
      if (opts.recipe) await tx.foodRecipe.create({ data: { ...s, productId: p.id, yieldQty: 1, instructions: opts.instructions ?? null, lines: recipeLines(opts.recipe) } });
      // Recipe per size (e.g. a Large latte uses more milk): variant recipes win over the base recipe when stock is deducted.
      for (const [vName, rows] of Object.entries(opts.variantRecipes || {})) {
        const v = await tx.productVariant.findFirst({ where: { productId: p.id, name: vName } });
        if (v) await tx.foodRecipe.create({ data: { ...s, productId: p.id, variantId: v.id, yieldQty: 1, instructions: opts.instructions ?? null, lines: recipeLines(rows) } });
      }
    }
  }
}

/**
 * Combo / meal deals (combo builder format): a BUNDLE at the deal price with one choice group per pick ("Drink",
 * "Side 1", "Side 2"); each option is an item at a size with its upcharge, taking that item's recipe off stock.
 * `build(opt)` returns the deals; opt(name, size, upchargeCents) picks a menu item.
 */
async function seedCombos(tx, c, stationKind, build) {
  const s = scopedOf(c);
  const items = new Map((await tx.product.findMany({ where: { businessId: c.businessId, kind: { in: ['MENU_ITEM', 'GOODS'] } }, include: { variants: true } })).map((p) => [p.name, p]));
  const opt = (name, size, upchargeCents = 0) => { const p = items.get(name); const v = size ? p.variants.find((x) => x.name === size) : null; return { productId: p.id, variantId: v?.id ?? null, upchargeCents, label: v ? `${p.name} (${v.name})` : p.name }; };
  const station = await tx.foodKitchenStation.findFirst({ where: { businessId: c.businessId, kind: stationKind } });
  const combosCat = await tx.category.create({ data: { ...s, name: 'Combos', icon: 'gift', color: '#7C3AED', sortOrder: 0 } });
  let sort = 0;
  for (const d of build(opt)) {
    const groupIds = [];
    for (const slot of d.slots) {
      const names = slot.count === 1 ? [slot.label] : Array.from({ length: slot.count }, (_, i) => `${slot.label} ${i + 1}`);
      for (const gName of names) {
        const g = await tx.modifierGroup.create({ data: { ...s, name: gName, minSelect: 1, maxSelect: 1, modifiers: { create: slot.options.map((o, i) => ({ ...s, name: o.label, priceCents: o.upchargeCents, sortOrder: i, ingredientProductId: o.productId, ingredientQty: 1, ingredientVariantId: o.variantId })) } } });
        groupIds.push(g.id);
      }
    }
    const combo = { slots: d.slots.map((x) => ({ label: x.label, count: x.count, optional: false, options: x.options.map(({ productId, variantId, upchargeCents }) => ({ productId, variantId, upchargeCents })) })), groupIds };
    const p = await tx.product.create({ data: { ...s, categoryId: combosCat.id, kind: 'BUNDLE', name: d.name, description: d.description, priceCents: d.priceCents, costCents: 0, trackStock: false, isQuickKey: true, stationId: station?.id ?? null, sortOrder: sort++, attributes: { combo } } });
    let gs = 0;
    for (const groupId of groupIds) await tx.productModifierGroup.create({ data: { ...s, productId: p.id, groupId, sortOrder: gs++ } });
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
  // Pub & bar demo: kegs and bottles stocked in litres (sizes on the product), every pour taken off by its recipe,
  // a weekday happy hour on draught beer and house spirits, and the kegs on tap.
  PUB_BAR: async (tx, c) => {
    const keg = (l) => ({ bar: { container: 'keg', sizeMl: l * 1000 } });
    const bottle = (ml) => ({ bar: { container: 'bottle', sizeMl: ml } });
    await seedMenu(tx, c, {
      // [name, unit, cost per litre (cents), litres in stock, size]: Lager $150 / 50 l keg; Whisky $21 / 700 ml bottle.
      ingredients: [
        ['House Lager keg', 'l', 300, 100, keg(50)], ['IPA keg', 'l', 480, 30, keg(30)], ['Stout keg', 'l', 450, 30, keg(30)],
        ['House Whisky bottle', 'l', 3000, 4.2, bottle(700)], ['Premium Whisky bottle', 'l', 6000, 2.1, bottle(700)], ['House Gin bottle', 'l', 2600, 3.5, bottle(700)],
        ['Tequila bottle', 'l', 3200, 2.1, bottle(700)], ['White Rum bottle', 'l', 2400, 2.1, bottle(700)], ['House Red wine bottle', 'l', 1200, 9, bottle(750)],
      ],
      modifierGroups: [{ name: 'Mixer', min: 0, max: 1, options: [['Soda', 0], ['Tonic', 100], ['Cola', 100]] }],
      categories: [
        { name: 'Draught beer', icon: 'beer', color: '#CA8A04', station: 'bar', items: [
          ['House Lager', 699, { age: 21, quick: true, code: 'LAG', variants: [['Half pint', 449], ['Pint', 699], ['Pitcher', 2299]], variantRecipes: { 'Half pint': [['House Lager keg', 0.284]], Pint: [['House Lager keg', 0.568]], Pitcher: [['House Lager keg', 1.704]] } }],
          ['IPA', 799, { age: 21, quick: true, code: 'IPA', variants: [['Half pint', 499], ['Pint', 799]], variantRecipes: { 'Half pint': [['IPA keg', 0.284]], Pint: [['IPA keg', 0.568]] } }],
          ['Stout', 799, { age: 21, code: 'STO', variants: [['Half pint', 499], ['Pint', 799]], variantRecipes: { 'Half pint': [['Stout keg', 0.284]], Pint: [['Stout keg', 0.568]] } }],
        ] },
        { name: 'Spirits & cocktails', icon: 'glass', color: '#7C3AED', station: 'bar', items: [
          ['House Whisky', 799, { age: 21, quick: true, code: 'WHI', groups: ['Mixer'], variants: [['Single 25 ml', 799], ['Double 50 ml', 1399]], variantRecipes: { 'Single 25 ml': [['House Whisky bottle', 0.025]], 'Double 50 ml': [['House Whisky bottle', 0.05]] } }],
          ['Premium Whisky', 1299, { age: 21, groups: ['Mixer'], variants: [['Single 25 ml', 1299], ['Double 50 ml', 2299]], variantRecipes: { 'Single 25 ml': [['Premium Whisky bottle', 0.025]], 'Double 50 ml': [['Premium Whisky bottle', 0.05]] } }],
          ['Gin & Tonic', 1099, { age: 21, quick: true, code: 'GT', recipe: [['House Gin bottle', 0.05]] }],
          ['Margarita', 1199, { age: 21, recipe: [['Tequila bottle', 0.05]] }],
          ['Mojito', 1099, { age: 21, recipe: [['White Rum bottle', 0.05]] }],
        ] },
        { name: 'Wine', icon: 'wine', color: '#9F1239', station: 'bar', items: [
          ['House Red', 899, { age: 21, variants: [['Glass 175 ml', 899], ['Bottle', 3200]], variantRecipes: { 'Glass 175 ml': [['House Red wine bottle', 0.175]], Bottle: [['House Red wine bottle', 0.75]] } }],
        ] },
        { name: 'Bar bites', icon: 'flame', color: '#F97316', items: [['Loaded Nachos', 1099, { quick: true }], ['Chicken Wings (8)', 1299], ['Fries', 599]] },
        { name: 'Soft drinks', icon: 'cup', color: '#2563EB', station: 'bar', items: [['Soda', 299, { kind: 'GOODS', cost: 80 }], ['Juice', 399, { kind: 'GOODS', cost: 120 }]] },
      ],
    });
    const s = scopedOf(c);
    const beer = await tx.category.findFirst({ where: { businessId: c.businessId, name: 'Draught beer' } });
    const house = await tx.product.findMany({ where: { businessId: c.businessId, name: { in: ['House Whisky', 'Gin & Tonic'] } } });
    await tx.foodHappyHour.create({ data: { ...s, name: 'Weekday happy hour', days: [1, 2, 3, 4, 5], startTime: '16:00', endTime: '19:00', kind: 'PERCENT', value: 25, categoryIds: [beer.id], productIds: [] } });
    await tx.foodHappyHour.create({ data: { ...s, name: 'House spirits $5', days: [1, 2, 3, 4, 5], startTime: '16:00', endTime: '18:00', kind: 'FIXED', value: 500, productIds: house.map((p) => p.id), categoryIds: [] } });
    for (const name of ['House Lager keg', 'IPA keg', 'Stout keg']) {
      const p = await tx.product.findFirst({ where: { businessId: c.businessId, name } });
      await tx.foodKeg.create({ data: { ...s, productId: p.id, sizeMl: p.attributes.bar.sizeMl, note: 'Demo keg on tap' } });
    }
  },
  // Coffee shop demo: drink builder (size → milk → temperature → shots & syrups), recipes per size, bakery case.
  COFFEE_SHOP: (tx, c) => seedMenu(tx, c, {
    ingredients: [['Espresso beans', 'kg', 2400, 10], ['Milk', 'l', 120, 40], ['Oat milk', 'l', 300, 12], ['Almond milk', 'l', 320, 8], ['Chai concentrate', 'l', 600, 5], ['Cocoa', 'kg', 1200, 3], ['Vanilla syrup', 'l', 900, 3], ['Caramel syrup', 'l', 900, 3]],
    modifierGroups: [
      { name: 'Milk', min: 0, max: 1, options: [['Whole milk', 0], ['Skim milk', 0], ['Oat milk', 70, 'Oat milk', 0.2], ['Almond milk', 70, 'Almond milk', 0.2], ['No milk', 0]] },
      { name: 'Make it', min: 0, max: 1, options: [['Hot', 0], ['Iced', 30], ['Blended', 80]] },
      { name: 'Shots', min: 0, max: 2, options: [['Extra shot', 90, 'Espresso beans', 0.009], ['Decaf', 0]] },
      { name: 'Syrups', min: 0, max: 3, options: [['Vanilla', 60, 'Vanilla syrup', 0.015], ['Caramel', 60, 'Caramel syrup', 0.015], ['Hazelnut', 60]] },
    ],
    categories: [
      { name: 'Espresso bar', icon: 'coffee', color: '#7C4A2D', station: 'barista', items: [
        ['Espresso', 299, { quick: true, code: 'ESP', groups: ['Shots'], variants: [['Single', 299], ['Double', 379]], recipe: [['Espresso beans', 0.009]], variantRecipes: { Double: [['Espresso beans', 0.018]] }, instructions: 'Grind 18 g, tamp, pull 25–30 s.' }],
        ['Americano', 349, { quick: true, code: 'AME', groups: ['Make it', 'Shots'], variants: [['Small', 349], ['Large', 429]], recipe: [['Espresso beans', 0.018]], instructions: 'Double shot over hot water (iced: over ice).' }],
        ['Cappuccino', 449, { quick: true, code: 'CAP', groups: ['Milk', 'Shots', 'Syrups'], variants: [['Small', 449], ['Medium', 499], ['Large', 549]], recipe: [['Espresso beans', 0.018], ['Milk', 0.12]], variantRecipes: { Medium: [['Espresso beans', 0.018], ['Milk', 0.16]], Large: [['Espresso beans', 0.027], ['Milk', 0.2]] }, instructions: 'Shot, then 1/3 steamed milk, 2/3 foam.' }],
        ['Latte', 479, { quick: true, code: 'LAT', groups: ['Milk', 'Make it', 'Shots', 'Syrups'], variants: [['Small', 479], ['Large', 579]], recipe: [['Espresso beans', 0.018], ['Milk', 0.2]], variantRecipes: { Large: [['Espresso beans', 0.027], ['Milk', 0.3]] }, instructions: 'Shot, steam milk to 65 °C, thin foam layer.' }],
        ['Flat White', 449, { groups: ['Milk', 'Shots'], recipe: [['Espresso beans', 0.018], ['Milk', 0.12]], instructions: 'Ristretto double, silky microfoam.' }],
        ['Mocha', 529, { groups: ['Milk', 'Make it', 'Shots'], variants: [['Small', 529], ['Large', 619]], recipe: [['Espresso beans', 0.018], ['Milk', 0.2], ['Cocoa', 0.02]] }],
      ] },
      { name: 'Tea & more', icon: 'cup', color: '#16A34A', station: 'barista', items: [
        ['Chai Latte', 449, { quick: true, groups: ['Milk', 'Make it'], variants: [['Small', 449], ['Large', 529]], recipe: [['Chai concentrate', 0.08], ['Milk', 0.18]] }],
        ['Hot Chocolate', 429, { groups: ['Milk', 'Syrups'], recipe: [['Cocoa', 0.03], ['Milk', 0.25]] }],
        ['Cold Brew', 449, { groups: ['Milk', 'Syrups'], recipe: [['Espresso beans', 0.025]] }],
      ] },
      { name: 'Bakery', icon: 'croissant', color: '#CA8A04', items: [['Butter Croissant', 349, { kind: 'GOODS', quick: true, cost: 120 }], ['Blueberry Muffin', 329, { kind: 'GOODS', cost: 110 }], ['Banana Bread', 379, { kind: 'GOODS', cost: 130 }], ['Almond Croissant', 399, { kind: 'GOODS', cost: 140 }]] },
    ],
  }),
  // Juice center demo: fresh produce in kg with shelf lives and use-by batches (spinach past use-by, strawberries
  // due today), juices and smoothies with a recipe per size, boosters that take stock, cold-pressed bottles from
  // production runs, and three combo deals.
  JUICE_CENTER: async (tx, c) => {
    const fresh = (days) => ({ produce: { shelfLifeDays: days } });
    // [name, unit, cost per kg (cents), kg in stock, attributes]
    await seedMenu(tx, c, {
      ingredients: [
        ['Orange', 'kg', 180, 40, fresh(10)], ['Carrot', 'kg', 120, 30, fresh(14)], ['Apple', 'kg', 220, 30, fresh(21)], ['Beetroot', 'kg', 150, 10, fresh(14)],
        ['Spinach', 'kg', 400, 4, fresh(3)], ['Kale', 'kg', 600, 3, fresh(4)], ['Cucumber', 'kg', 180, 10, fresh(5)], ['Celery', 'kg', 250, 6, fresh(7)],
        ['Ginger', 'kg', 600, 3, fresh(21)], ['Lemon', 'kg', 300, 5, fresh(14)], ['Pineapple', 'kg', 200, 12, fresh(5)], ['Mango', 'kg', 350, 10, fresh(4)],
        ['Banana', 'kg', 160, 10, fresh(4)], ['Strawberries', 'kg', 900, 4, fresh(3)], ['Blueberries', 'kg', 1400, 3, fresh(5)], ['Watermelon', 'kg', 90, 15, fresh(5)],
        ['Mint', 'kg', 1500, 0.5, fresh(4)],
        ['Greek yogurt', 'kg', 500, 8], ['Almond milk', 'l', 320, 8], ['Chia seeds', 'kg', 1200, 2], ['Protein powder', 'kg', 2800, 2], ['Honey', 'kg', 1100, 2],
      ],
      modifierGroups: [
        { name: 'Boosters', min: 0, max: 3, options: [['Chia seeds', 75, 'Chia seeds', 0.015], ['Protein', 150, 'Protein powder', 0.03], ['Ginger kick', 100, 'Ginger', 0.03], ['Honey', 50, 'Honey', 0.02]] },
        { name: 'Ice', min: 0, max: 1, options: [['Regular ice', 0], ['Light ice', 0], ['No ice', 0]] },
      ],
      categories: [
        { name: 'Fresh juices', icon: 'citrus', color: '#16A34A', station: 'juice', items: [
          ['Fresh Orange', 499, { quick: true, code: 'OJ', groups: ['Boosters', 'Ice'], variants: [['Regular', 499], ['Large', 649]], recipe: [['Orange', 0.6]], variantRecipes: { Large: [['Orange', 0.9]] }, instructions: 'Press 600 g oranges (Large 900 g). Strain, serve over ice unless asked.' }],
          ['ABC (Apple Beet Carrot)', 549, { quick: true, code: 'ABC', groups: ['Boosters', 'Ice'], variants: [['Regular', 549], ['Large', 699]], recipe: [['Apple', 0.25], ['Beetroot', 0.15], ['Carrot', 0.25]], variantRecipes: { Large: [['Apple', 0.375], ['Beetroot', 0.225], ['Carrot', 0.375]] } }],
          ['Green Detox', 599, { quick: true, code: 'GRN', groups: ['Boosters', 'Ice'], variants: [['Regular', 599], ['Large', 749]], recipe: [['Spinach', 0.06], ['Kale', 0.04], ['Cucumber', 0.2], ['Celery', 0.12], ['Apple', 0.15], ['Lemon', 0.03]], variantRecipes: { Large: [['Spinach', 0.09], ['Kale', 0.06], ['Cucumber', 0.3], ['Celery', 0.18], ['Apple', 0.225], ['Lemon', 0.045]] }, instructions: 'Greens first, then cucumber and apple to push them through. Lemon last.' }],
          ['Carrot Ginger', 499, { code: 'CG', groups: ['Boosters', 'Ice'], variants: [['Regular', 499], ['Large', 649]], recipe: [['Carrot', 0.5], ['Ginger', 0.02], ['Apple', 0.1]], variantRecipes: { Large: [['Carrot', 0.75], ['Ginger', 0.03], ['Apple', 0.15]] } }],
          ['Watermelon Mint', 499, { code: 'WM', groups: ['Ice'], variants: [['Regular', 499], ['Large', 649]], recipe: [['Watermelon', 0.6], ['Mint', 0.005]], variantRecipes: { Large: [['Watermelon', 0.9], ['Mint', 0.008]] } }],
        ] },
        { name: 'Smoothies', icon: 'blender', color: '#DB2777', station: 'juice', items: [
          ['Berry Blast', 649, { quick: true, code: 'BB', groups: ['Boosters'], variants: [['Regular', 649], ['Large', 799]], recipe: [['Strawberries', 0.1], ['Blueberries', 0.08], ['Banana', 0.12], ['Greek yogurt', 0.15]], variantRecipes: { Large: [['Strawberries', 0.15], ['Blueberries', 0.12], ['Banana', 0.18], ['Greek yogurt', 0.22]] } }],
          ['Mango Tango', 599, { quick: true, code: 'MT', groups: ['Boosters'], variants: [['Regular', 599], ['Large', 749]], recipe: [['Mango', 0.25], ['Pineapple', 0.1], ['Greek yogurt', 0.12]], variantRecipes: { Large: [['Mango', 0.375], ['Pineapple', 0.15], ['Greek yogurt', 0.18]] } }],
          ['Tropical Green', 649, { code: 'TG', groups: ['Boosters'], variants: [['Regular', 649], ['Large', 799]], recipe: [['Pineapple', 0.15], ['Mango', 0.1], ['Spinach', 0.04], ['Banana', 0.1], ['Almond milk', 0.2]] }],
        ] },
        { name: 'Shots & bowls', icon: 'leaf', color: '#CA8A04', station: 'juice', items: [
          ['Ginger Shot', 299, { quick: true, code: 'GS', recipe: [['Ginger', 0.06], ['Lemon', 0.02]] }],
          ['Acai Bowl', 899, { code: 'ACAI', recipe: [['Banana', 0.1], ['Strawberries', 0.05], ['Blueberries', 0.05], ['Greek yogurt', 0.1], ['Honey', 0.01]] }],
        ] },
        { name: 'Snacks', icon: 'cookie', color: '#A16207', items: [['Energy Bar', 299, { kind: 'GOODS', cost: 110 }], ['Banana Bread', 349, { kind: 'GOODS', cost: 120 }]] },
        { name: 'Cold-pressed bottles', icon: 'bottle', color: '#0EA5E9', items: [
          ['Cold-pressed OJ 350ml', 699, { kind: 'GOODS', cost: 180, recipe: [['Orange', 0.8]] }],
          ['Cold-pressed Green 350ml', 799, { kind: 'GOODS', cost: 240, recipe: [['Spinach', 0.06], ['Kale', 0.05], ['Cucumber', 0.25], ['Celery', 0.15], ['Apple', 0.15]] }],
        ] },
      ],
    });
    const s = scopedOf(c);
    const day = (n) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return new Date(d.getTime() + n * 86400000); };
    const lot = (n) => day(n).toISOString().slice(0, 10);
    // One delivery batch per produce item: most fresh, spinach past use-by and strawberries due today (to show the write-off).
    const special = { Spinach: { received: -4, useBy: -1 }, Strawberries: { received: -3, useBy: 0 }, Mango: { received: -2, useBy: 2 } };
    const produce = await tx.product.findMany({ where: { businessId: c.businessId, attributes: { path: ['produce', 'shelfLifeDays'], gt: 0 } } });
    for (const p of produce) {
      const lvl = await tx.stockLevel.findFirst({ where: { businessId: c.businessId, productId: p.id, variantKey: '' } });
      const sp = special[p.name] || { received: -1, useBy: p.attributes.produce.shelfLifeDays - 1 };
      await tx.batch.create({ data: { ...s, productId: p.id, lotNumber: `${lot(sp.received)}-${p.name.replace(/\s+/g, '')}`, expiresAt: day(sp.useBy), receivedQty: lvl.quantity, remainingQty: lvl.quantity, costCents: p.costCents, origin: 'juice_receive' } });
    }
    // Cold-pressed bottles: made in production runs (fruit already came off), each run with a 3-day use-by.
    for (const [name, useBy] of [['Cold-pressed OJ 350ml', 3], ['Cold-pressed Green 350ml', 1]]) {
      const p = await tx.product.findFirst({ where: { businessId: c.businessId, name } });
      const run = await tx.foodProductionBatch.create({ data: { ...s, number: `PB-DEMO-${p.name.includes('OJ') ? 1 : 2}`, productId: p.id, quantity: 48, expiresAt: day(useBy), notes: 'Demo production run' } });
      await tx.batch.create({ data: { ...s, productId: p.id, lotNumber: run.number, expiresAt: day(useBy), receivedQty: 48, remainingQty: 48, costCents: p.costCents, origin: 'production' } });
    }
    // Combo deals: deal price + one choice group per pick (option = item at a size, upcharge as its price).
    const juices = ['Fresh Orange', 'ABC (Apple Beet Carrot)', 'Carrot Ginger', 'Watermelon Mint'];
    await seedCombos(tx, c, 'juice', (opt) => [
      { name: 'Juice + Acai Bowl', priceCents: 1299, description: 'Any regular juice with an acai bowl.', slots: [{ label: 'Juice', count: 1, options: [...juices.map((j) => opt(j, 'Regular')), opt('Green Detox', 'Regular', 50)] }, { label: 'Bowl', count: 1, options: [opt('Acai Bowl')] }] },
      { name: 'Two Large Juices', priceCents: 1199, description: 'Pick any two large juices.', slots: [{ label: 'Juice', count: 2, options: [...juices.map((j) => opt(j, 'Large')), opt('Green Detox', 'Large', 100)] }] },
      { name: 'Smoothie + Snack', priceCents: 849, description: 'A regular smoothie with an energy bar or banana bread.', slots: [{ label: 'Smoothie', count: 1, options: ['Berry Blast', 'Mango Tango', 'Tropical Green'].map((n) => opt(n, 'Regular')) }, { label: 'Snack', count: 1, options: [opt('Energy Bar'), opt('Banana Bread')] }] },
    ]);
  },
  // Fast food demo: burgers on the grill, fried chicken and sides on the fryer, drinks and desserts at the cold station,
  // each with a simple recipe (patties, buns, fries by weight), and three meal deals built with the combo builder.
  FAST_FOOD: async (tx, c) => {
    await seedMenu(tx, c, {
      // [name, unit, cost (cents), stock]
      ingredients: [
        ['Beef patty', 'each', 95, 200], ['Chicken fillet', 'each', 110, 160], ['Veg patty', 'each', 60, 120], ['Burger bun', 'each', 22, 400],
        ['Cheese slice', 'each', 14, 400], ['Chicken pieces', 'each', 70, 320], ['Frozen fries', 'kg', 260, 80], ['Tortilla', 'each', 18, 150],
        ['Soft-serve mix', 'l', 280, 30], ['Drink syrup', 'l', 650, 20],
      ],
      modifierGroups: [
        { name: 'Burger extras', min: 0, max: 4, options: [['Extra cheese', 75, 'Cheese slice', 1], ['Extra patty', 199, 'Beef patty', 1], ['Jalapeños', 50], ['No onion', 0], ['No pickles', 0]] },
        { name: 'Sauce', min: 0, max: 2, options: [['Ketchup', 0], ['BBQ', 25], ['Ranch', 25], ['Hot sauce', 25]] },
        { name: 'Ice', min: 0, max: 1, options: [['Regular ice', 0], ['Light ice', 0], ['No ice', 0]] },
      ],
      categories: [
        { name: 'Burgers', icon: 'burger', color: '#DC2626', station: 'grill', items: [
          ['Classic Burger', 549, { quick: true, code: 'CB', groups: ['Burger extras'], variants: [['Single', 549], ['Double', 749]], recipe: [['Beef patty', 1], ['Burger bun', 1]], variantRecipes: { Double: [['Beef patty', 2], ['Burger bun', 1]] }, prep: 4 }],
          ['Cheeseburger', 599, { quick: true, code: 'CHB', groups: ['Burger extras'], variants: [['Single', 599], ['Double', 799]], recipe: [['Beef patty', 1], ['Burger bun', 1], ['Cheese slice', 1]], variantRecipes: { Double: [['Beef patty', 2], ['Burger bun', 1], ['Cheese slice', 2]] }, prep: 4 }],
          ['Spicy Chicken Burger', 649, { quick: true, code: 'SCB', groups: ['Burger extras'], recipe: [['Chicken fillet', 1], ['Burger bun', 1]], prep: 5 }],
          ['Veggie Burger', 529, { code: 'VB', groups: ['Burger extras'], recipe: [['Veg patty', 1], ['Burger bun', 1]], prep: 4 }],
        ] },
        { name: 'Chicken', icon: 'drumstick', color: '#EA580C', station: 'kitchen', items: [
          ['Fried Chicken (2 pc)', 699, { quick: true, code: 'FC2', groups: ['Sauce'], recipe: [['Chicken pieces', 2]], prep: 6 }],
          ['Chicken Bucket (8 pc)', 1999, { quick: true, code: 'BKT', recipe: [['Chicken pieces', 8]], prep: 8 }],
          ['Chicken Strips (3 pc)', 599, { code: 'STR', groups: ['Sauce'], recipe: [['Chicken pieces', 2]], prep: 5 }],
          ['Chicken Wrap', 579, { code: 'WRP', groups: ['Sauce'], recipe: [['Chicken fillet', 1], ['Tortilla', 1]], prep: 5 }],
        ] },
        { name: 'Sides', icon: 'flame', color: '#F59E0B', station: 'kitchen', items: [
          ['Fries', 299, { quick: true, code: 'FRY', variants: [['Regular', 299], ['Large', 399]], recipe: [['Frozen fries', 0.12]], variantRecipes: { Large: [['Frozen fries', 0.18]] }, prep: 3 }],
          ['Chicken Nuggets (6 pc)', 499, { quick: true, code: 'NUG', groups: ['Sauce'], recipe: [['Chicken pieces', 1]], prep: 4 }],
          ['Onion Rings', 349, { code: 'ONR', prep: 3 }],
          ['Coleslaw', 249, { code: 'CSL', prep: 1 }],
        ] },
        { name: 'Drinks', icon: 'cup', color: '#0EA5E9', station: 'cold', items: [
          ['Soft Drink', 199, { quick: true, code: 'SD', groups: ['Ice'], variants: [['Regular', 199], ['Large', 249]], recipe: [['Drink syrup', 0.06]], variantRecipes: { Large: [['Drink syrup', 0.09]] }, prep: 1 }],
          ['Iced Tea', 229, { code: 'IT', groups: ['Ice'], variants: [['Regular', 229], ['Large', 279]], prep: 1 }],
          ['Chocolate Shake', 449, { code: 'SHK', recipe: [['Soft-serve mix', 0.25]], prep: 2 }],
          ['Bottled Water', 149, { kind: 'GOODS', cost: 40 }],
        ] },
        { name: 'Desserts', icon: 'ice-cream', color: '#DB2777', station: 'cold', items: [
          ['Soft Serve Cone', 149, { quick: true, code: 'CONE', recipe: [['Soft-serve mix', 0.1]], prep: 1 }],
          ['Hot Fudge Sundae', 299, { code: 'SUN', recipe: [['Soft-serve mix', 0.15]], prep: 2 }],
          ['Apple Pie', 199, { kind: 'GOODS', cost: 60 }],
        ] },
      ],
    });
    // Meal deals (combo builder): a burger meal, a chicken bucket meal for sharing and a kids meal.
    const burgers = [['Classic Burger', 'Single', 0], ['Cheeseburger', 'Single', 50], ['Spicy Chicken Burger', null, 100], ['Veggie Burger', null, 0]];
    await seedCombos(tx, c, 'grill', (opt) => [
      { name: 'Burger Meal', priceCents: 899, description: 'A burger with regular fries and a regular drink.', slots: [
        { label: 'Burger', count: 1, options: burgers.map(([n, size, up]) => opt(n, size, up)) },
        { label: 'Side', count: 1, options: [opt('Fries', 'Regular'), opt('Onion Rings', null, 50), opt('Coleslaw')] },
        { label: 'Drink', count: 1, options: [opt('Soft Drink', 'Regular'), opt('Iced Tea', 'Regular'), opt('Chocolate Shake', null, 200), opt('Bottled Water')] },
      ] },
      { name: 'Bucket Meal (8 pc)', priceCents: 2799, description: '8 pieces of chicken, two large sides and two large drinks.', slots: [
        { label: 'Chicken', count: 1, options: [opt('Chicken Bucket (8 pc)')] },
        { label: 'Side', count: 2, options: [opt('Fries', 'Large'), opt('Coleslaw'), opt('Onion Rings')] },
        { label: 'Drink', count: 2, options: [opt('Soft Drink', 'Large'), opt('Iced Tea', 'Large')] },
      ] },
      { name: 'Kids Meal', priceCents: 649, description: 'Nuggets or a single cheeseburger, regular fries, a drink and a cone.', slots: [
        { label: 'Main', count: 1, options: [opt('Chicken Nuggets (6 pc)'), opt('Cheeseburger', 'Single')] },
        { label: 'Side', count: 1, options: [opt('Fries', 'Regular')] },
        { label: 'Drink', count: 1, options: [opt('Soft Drink', 'Regular'), opt('Bottled Water')] },
        { label: 'Treat', count: 1, options: [opt('Soft Serve Cone')] },
      ] },
    ]);
  },
};
