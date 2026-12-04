/**
 * Pub & bar starter menu (India). Alcohol is outside GST: it goes in the "Liquor - state VAT" tax group,
 * which starts at 0% so you can set your state's VAT. Food and soft drinks are GST 5%.
 * Spirits are priced per 30 ml peg with a 60 ml variant. Age limit set to 21; change it to your state's legal age.
 */
export default {
  key: 'PUB_BAR', slug: 'pub-bar', name: 'Pub & bar', prefix: 'PUB', engine: 'food',
  kind: 'MENU_ITEM', tax: 'GST 5%', costRatio: 0.35,
  modifierGroups: [
    { name: 'Mixer', min: 0, max: 1, options: [['Soda', 0], ['Water', 0], ['Cola', 40], ['Tonic water', 60], ['Ginger ale', 60]] },
    { name: 'Ice', min: 0, max: 1, options: [['With ice', 0], ['No ice', 0], ['On the rocks', 0]] },
    { name: 'Spice level', min: 1, max: 1, options: [['Mild', 0], ['Medium', 0], ['Spicy', 0]] },
  ],
  categories: [
    { name: 'Draught Beer', icon: 'beer', color: '#CA8A04', station: 'bar', tax: 'Liquor - state VAT', age: 21, prep: 2, items: [
      ['Lager Draught', 220, { quick: true, code: 'LAG', variants: [['330 ml', 220], ['500 ml', 320], ['Pitcher 1.5 L', 900]] }],
      ['Wheat Beer Draught', 280, { variants: [['330 ml', 280], ['500 ml', 380]] }],
      ['Stout Draught', 300, { variants: [['330 ml', 300], ['500 ml', 410]] }],
      ['Craft IPA Draught', 320, { variants: [['330 ml', 320], ['500 ml', 440]] }],
    ] },
    { name: 'Bottled Beer', icon: 'bottle', color: '#A16207', station: 'bar', tax: 'Liquor - state VAT', age: 21, kind: 'GOODS', stock: 48, costRatio: 0.55, prep: 1, items: [
      ['Premium Lager Bottle 650 ml', 350, { quick: true }],
      ['Strong Beer Bottle 650 ml', 330],
      ['Premium Lager Pint 330 ml', 220],
      ['Imported Lager 330 ml', 400],
      ['Wheat Beer Can 500 ml', 320],
    ] },
    { name: 'Whisky', icon: 'glass', color: '#92400E', station: 'bar', tax: 'Liquor - state VAT', age: 21, groups: ['Mixer', 'Ice'], prep: 2, items: [
      ['Regular Whisky (30 ml)', 150, { variants: [['30 ml', 150], ['60 ml', 290]] }],
      ['Premium Whisky (30 ml)', 220, { quick: true, variants: [['30 ml', 220], ['60 ml', 420]] }],
      ['Blended Scotch (30 ml)', 380, { variants: [['30 ml', 380], ['60 ml', 740]] }],
      ['Single Malt (30 ml)', 650, { variants: [['30 ml', 650], ['60 ml', 1280]] }],
    ] },
    { name: 'Vodka, Rum & Gin', icon: 'glass', color: '#7C3AED', station: 'bar', tax: 'Liquor - state VAT', age: 21, groups: ['Mixer', 'Ice'], prep: 2, items: [
      ['Vodka (30 ml)', 180, { variants: [['30 ml', 180], ['60 ml', 340]] }],
      ['Dark Rum (30 ml)', 150, { variants: [['30 ml', 150], ['60 ml', 290]] }],
      ['White Rum (30 ml)', 160, { variants: [['30 ml', 160], ['60 ml', 300]] }],
      ['Dry Gin (30 ml)', 200, { variants: [['30 ml', 200], ['60 ml', 380]] }],
      ['Tequila Shot (30 ml)', 300],
      ['Brandy (30 ml)', 150, { variants: [['30 ml', 150], ['60 ml', 290]] }],
    ] },
    { name: 'Wine', icon: 'wine', color: '#881337', station: 'bar', tax: 'Liquor - state VAT', age: 21, prep: 2, items: [
      ['Red Wine Glass', 380, { variants: [['Glass', 380], ['Bottle', 1800]] }],
      ['White Wine Glass', 380, { variants: [['Glass', 380], ['Bottle', 1800]] }],
      ['Sparkling Wine Glass', 450],
    ] },
    { name: 'Cocktails', icon: 'cocktail', color: '#DB2777', station: 'bar', tax: 'Liquor - state VAT', age: 21, prep: 5, items: [
      ['Mojito', 380, { quick: true, code: 'MOJ' }],
      ['Long Island Iced Tea', 520],
      ['Cosmopolitan', 420],
      ['Margarita', 450],
      ['Whisky Sour', 450],
      ['Pina Colada', 420],
      ['Cuba Libre', 380],
      ['Bloody Mary', 420],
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
