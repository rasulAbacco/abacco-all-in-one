/**
 * Pub & bar starter menu (India). Alcohol is outside GST: it goes in the "Liquor - state VAT" tax group,
 * which starts at 0% so you can set your state's VAT. Food and soft drinks are GST 5%.
 * Spirits are priced per 30 ml peg with a 60 ml variant. Age limit set to 21; change it to your state's legal age.
 *
 * Measures: every draught beer, spirit and wine is poured from a keg or bottle (stocked in litres with its size),
 * and each size has a recipe, so a 60 ml peg takes 60 ml off the bottle. Four kegs start on tap, and there is a
 * weekday happy hour on draught beer and house spirits.
 */
const bottle = (name, ml, costPerBottle, bottles) => ({ name, unit: 'l', cost: Math.round((costPerBottle * 1000) / ml), stock: (bottles * ml) / 1000, par: (2 * ml) / 1000, reorder: (6 * ml) / 1000, attrs: { bar: { container: 'bottle', sizeMl: ml } } });
const keg = (name, litres, costPerKeg, kegs) => ({ name, unit: 'l', cost: Math.round(costPerKeg / litres), stock: litres * kegs, par: litres, reorder: litres * 2, attrs: { bar: { container: 'keg', sizeMl: litres * 1000 } } });
/** Peg sizes 30 / 60 ml from one bottle. */
const pegs = (from, p30, p60) => ({ pourFrom: from, variants: [['30 ml', p30], ['60 ml', p60]], variantRecipes: { '30 ml': [[from, 0.03]], '60 ml': [[from, 0.06]] } });
const draught = (from, sizes) => ({ pourFrom: from, variants: sizes.map(([n, , p]) => [n, p]), variantRecipes: Object.fromEntries(sizes.map(([n, litres]) => [n, [[from, litres]]])) });

export default {
  key: 'PUB_BAR', slug: 'pub-bar', name: 'Pub & bar', prefix: 'PUB', engine: 'food',
  kind: 'MENU_ITEM', tax: 'GST 5%', costRatio: 0.35,
  ingredients: [
    keg('Lager keg 50 L', 50, 9000, 2), keg('Wheat beer keg 30 L', 30, 7200, 1), keg('Stout keg 30 L', 30, 7800, 1), keg('Craft IPA keg 30 L', 30, 8400, 1),
    bottle('Regular Whisky 750 ml', 750, 700, 6), bottle('Premium Whisky 750 ml', 750, 1400, 6), bottle('Blended Scotch 750 ml', 750, 2800, 4), bottle('Single Malt 750 ml', 750, 5200, 3),
    bottle('Vodka 750 ml', 750, 1100, 6), bottle('Dark Rum 750 ml', 750, 600, 6), bottle('White Rum 750 ml', 750, 750, 6), bottle('Dry Gin 750 ml', 750, 1500, 5),
    bottle('Tequila 750 ml', 750, 2600, 3), bottle('Brandy 750 ml', 750, 650, 4), bottle('Triple Sec 750 ml', 750, 1800, 2),
    bottle('Red Wine 750 ml', 750, 750, 12), bottle('White Wine 750 ml', 750, 750, 12), bottle('Sparkling Wine 750 ml', 750, 1100, 6),
  ],
  kegs: ['Lager keg 50 L', 'Wheat beer keg 30 L', 'Stout keg 30 L', 'Craft IPA keg 30 L'],
  happyHours: [
    { name: 'Weekday happy hour (draught)', days: [1, 2, 3, 4, 5], start: '16:00', end: '19:00', kind: 'PERCENT', value: 25, categories: ['Draught Beer'] },
    { name: 'House spirits happy hour', days: [1, 2, 3, 4, 5], start: '17:00', end: '19:00', kind: 'PERCENT', value: 30, products: ['Regular Whisky (30 ml)', 'Dark Rum (30 ml)', 'Vodka (30 ml)'] },
  ],
  modifierGroups: [
    { name: 'Mixer', min: 0, max: 1, options: [['Soda', 0], ['Water', 0], ['Cola', 40], ['Tonic water', 60], ['Ginger ale', 60]] },
    { name: 'Ice', min: 0, max: 1, options: [['With ice', 0], ['No ice', 0], ['On the rocks', 0]] },
    { name: 'Spice level', min: 1, max: 1, options: [['Mild', 0], ['Medium', 0], ['Spicy', 0]] },
  ],
  categories: [
    { name: 'Draught Beer', icon: 'beer', color: '#CA8A04', station: 'bar', tax: 'Liquor - state VAT', age: 21, prep: 2, items: [
      ['Lager Draught', 220, { quick: true, code: 'LAG', ...draught('Lager keg 50 L', [['330 ml', 0.33, 220], ['500 ml', 0.5, 320], ['Pitcher 1.5 L', 1.5, 900]]) }],
      ['Wheat Beer Draught', 280, draught('Wheat beer keg 30 L', [['330 ml', 0.33, 280], ['500 ml', 0.5, 380]])],
      ['Stout Draught', 300, draught('Stout keg 30 L', [['330 ml', 0.33, 300], ['500 ml', 0.5, 410]])],
      ['Craft IPA Draught', 320, draught('Craft IPA keg 30 L', [['330 ml', 0.33, 320], ['500 ml', 0.5, 440]])],
    ] },
    { name: 'Bottled Beer', icon: 'bottle', color: '#A16207', station: 'bar', tax: 'Liquor - state VAT', age: 21, kind: 'GOODS', stock: 48, costRatio: 0.55, prep: 1, items: [
      ['Premium Lager Bottle 650 ml', 350, { quick: true }],
      ['Strong Beer Bottle 650 ml', 330],
      ['Premium Lager Pint 330 ml', 220],
      ['Imported Lager 330 ml', 400],
      ['Wheat Beer Can 500 ml', 320],
    ] },
    { name: 'Whisky', icon: 'glass', color: '#92400E', station: 'bar', tax: 'Liquor - state VAT', age: 21, groups: ['Mixer', 'Ice'], prep: 2, items: [
      ['Regular Whisky (30 ml)', 150, pegs('Regular Whisky 750 ml', 150, 290)],
      ['Premium Whisky (30 ml)', 220, { quick: true, ...pegs('Premium Whisky 750 ml', 220, 420) }],
      ['Blended Scotch (30 ml)', 380, pegs('Blended Scotch 750 ml', 380, 740)],
      ['Single Malt (30 ml)', 650, pegs('Single Malt 750 ml', 650, 1280)],
    ] },
    { name: 'Vodka, Rum & Gin', icon: 'glass', color: '#7C3AED', station: 'bar', tax: 'Liquor - state VAT', age: 21, groups: ['Mixer', 'Ice'], prep: 2, items: [
      ['Vodka (30 ml)', 180, pegs('Vodka 750 ml', 180, 340)],
      ['Dark Rum (30 ml)', 150, pegs('Dark Rum 750 ml', 150, 290)],
      ['White Rum (30 ml)', 160, pegs('White Rum 750 ml', 160, 300)],
      ['Dry Gin (30 ml)', 200, pegs('Dry Gin 750 ml', 200, 380)],
      ['Tequila Shot (30 ml)', 300, { pourFrom: 'Tequila 750 ml', recipe: [['Tequila 750 ml', 0.03]], groups: [] }],
      ['Brandy (30 ml)', 150, pegs('Brandy 750 ml', 150, 290)],
    ] },
    { name: 'Wine', icon: 'wine', color: '#881337', station: 'bar', tax: 'Liquor - state VAT', age: 21, prep: 2, items: [
      ['Red Wine Glass', 380, { pourFrom: 'Red Wine 750 ml', variants: [['Glass 150 ml', 380], ['Bottle', 1800]], variantRecipes: { 'Glass 150 ml': [['Red Wine 750 ml', 0.15]], Bottle: [['Red Wine 750 ml', 0.75]] } }],
      ['White Wine Glass', 380, { pourFrom: 'White Wine 750 ml', variants: [['Glass 150 ml', 380], ['Bottle', 1800]], variantRecipes: { 'Glass 150 ml': [['White Wine 750 ml', 0.15]], Bottle: [['White Wine 750 ml', 0.75]] } }],
      ['Sparkling Wine Glass', 450, { pourFrom: 'Sparkling Wine 750 ml', recipe: [['Sparkling Wine 750 ml', 0.15]] }],
    ] },
    { name: 'Cocktails', icon: 'cocktail', color: '#DB2777', station: 'bar', tax: 'Liquor - state VAT', age: 21, prep: 5, items: [
      ['Mojito', 380, { quick: true, code: 'MOJ', recipe: [['White Rum 750 ml', 0.06]], instructions: '60 ml white rum, lime, mint, sugar, soda.' }],
      ['Long Island Iced Tea', 520, { recipe: [['Vodka 750 ml', 0.015], ['White Rum 750 ml', 0.015], ['Dry Gin 750 ml', 0.015], ['Tequila 750 ml', 0.015], ['Triple Sec 750 ml', 0.015]], instructions: '15 ml each of vodka, rum, gin, tequila and triple sec; sour mix, cola top.' }],
      ['Cosmopolitan', 420, { recipe: [['Vodka 750 ml', 0.045], ['Triple Sec 750 ml', 0.015]] }],
      ['Margarita', 450, { recipe: [['Tequila 750 ml', 0.045], ['Triple Sec 750 ml', 0.02]] }],
      ['Whisky Sour', 450, { recipe: [['Regular Whisky 750 ml', 0.06]] }],
      ['Pina Colada', 420, { recipe: [['White Rum 750 ml', 0.06]] }],
      ['Cuba Libre', 380, { recipe: [['Dark Rum 750 ml', 0.06]] }],
      ['Bloody Mary', 420, { recipe: [['Vodka 750 ml', 0.06]] }],
      ['Gin & Tonic', 400, { quick: true, code: 'GT', recipe: [['Dry Gin 750 ml', 0.06]] }],
      ['Old Fashioned', 520, { recipe: [['Premium Whisky 750 ml', 0.06]] }],
      ['Screwdriver', 380, { recipe: [['Vodka 750 ml', 0.06]] }],
      ['Tequila Sunrise', 450, { recipe: [['Tequila 750 ml', 0.045]] }],
    ] },
    { name: 'Mocktails & Soft Drinks', icon: 'cup', color: '#2563EB', station: 'bar', prep: 3, items: [
      ['Virgin Mojito', 220, { quick: true }],
      ['Fresh Lime Soda', 120, { variants: [['Sweet', 120], ['Salted', 120]] }],
      ['Blue Lagoon Mocktail', 240],
      ['Energy Drink 250 ml', 200, { kind: 'GOODS', stock: 48, cost: 115 }],
      ['Soft Drink 300 ml', 90, { kind: 'GOODS', stock: 96, cost: 28 }],
      ['Packaged Drinking Water 1 L', 60, { kind: 'GOODS', stock: 96, cost: 8 }],
      ['Club Soda 300 ml', 60, { kind: 'GOODS', stock: 96, cost: 15 }],
    ] },
    { name: 'Bar Bites', icon: 'flame', color: '#F97316', station: 'kitchen', prep: 12, items: [
      ['Masala Peanuts', 160, { veg: true, quick: true }],
      ['French Fries', 190, { veg: true, quick: true }],
      ['Peri Peri Fries', 220, { veg: true }],
      ['Loaded Nachos', 290, { veg: true }],
      ['Chilli Paneer Dry', 320, { veg: true, groups: ['Spice level'] }],
      ['Crispy Chilli Babycorn', 290, { veg: true, groups: ['Spice level'] }],
      ['Chicken Wings (8 pcs)', 360, { veg: false, groups: ['Spice level'] }],
      ['Chicken 65', 340, { veg: false, groups: ['Spice level'] }],
      ['Chicken Seekh Kabab', 380, { veg: false }],
      ['Fish Fingers', 400, { veg: false }],
      ['Chicken Lollipop', 360, { veg: false }],
      ['Masala Papad', 90, { veg: true }],
      ['Paneer Tikka', 340, { veg: true, groups: ['Spice level'] }],
    ] },
  ],
};
