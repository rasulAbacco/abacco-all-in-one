/**
 * Liquor wholesaler starter list (India, generic case packs, ₹ per case at wholesale).
 * Alcohol is outside GST: it uses the "Liquor - state VAT" group (starts at 0%, set your state's rate).
 * Mixers and non-alcoholic items carry GST. Prices vary a lot by state excise; adjust to your rate card.
 * attributes: exciseClass, volumeMl (total per case), abv, packSize.
 */
const a = (exciseClass, packSize, bottleMl, abv) => ({ exciseClass, packSize, bottleMl, volumeMl: packSize * bottleMl, abv });

export default {
  key: 'LIQUOR_WHOLESALER', slug: 'liquor-wholesaler', name: 'Liquor wholesaler', prefix: 'LQ', engine: 'special',
  kind: 'GOODS', tax: 'Liquor - state VAT', costRatio: 0.88, barcodes: true, barcodeCode: '21', stock: 40,
  categories: [
    { name: 'Beer', color: '#CA8A04', unit: 'case', age: 21, items: [
      ['Premium Lager 650 ml x 12', 1800, { attrs: a('beer', 12, 650, 4.8), quick: true }],
      ['Strong Beer 650 ml x 12', 1900, { attrs: a('beer', 12, 650, 7.5), quick: true }],
      ['Mild Lager 650 ml x 12', 1650, { attrs: a('beer', 12, 650, 4.5) }],
      ['Premium Lager Can 500 ml x 24', 3300, { attrs: a('beer', 24, 500, 4.8) }],
      ['Strong Beer Can 500 ml x 24', 3400, { attrs: a('beer', 24, 500, 7.5) }],
      ['Wheat Beer 330 ml x 24', 3600, { attrs: a('beer', 24, 330, 5) }],
      ['Craft IPA 330 ml x 24', 4200, { attrs: a('beer', 24, 330, 6.5) }],
      ['Imported Lager 330 ml x 24', 4800, { attrs: a('beer', 24, 330, 5) }],
      ['Draught Beer Keg 30 L', 6500, { unit: 'keg', attrs: { exciseClass: 'beer', volumeMl: 30000, abv: 5 }, stock: 10 }],
    ] },
    { name: 'Whisky', color: '#92400E', unit: 'case', age: 21, items: [
      ['Regular Whisky 750 ml x 12', 7200, { attrs: a('spirits', 12, 750, 42.8), quick: true }],
      ['Regular Whisky 180 ml x 48', 8400, { attrs: a('spirits', 48, 180, 42.8) }],
      ['Premium Whisky 750 ml x 12', 10800, { attrs: a('spirits', 12, 750, 42.8) }],
      ['Premium Whisky 375 ml x 24', 11000, { attrs: a('spirits', 24, 375, 42.8) }],
      ['Deluxe Whisky 750 ml x 12', 14400, { attrs: a('spirits', 12, 750, 42.8) }],
      ['Blended Scotch 750 ml x 12', 30000, { attrs: a('spirits', 12, 750, 40), stock: 15 }],
      ['Single Malt 750 ml x 6', 27000, { attrs: a('spirits', 6, 750, 46), stock: 10 }],
      ['Indian Single Malt 750 ml x 6', 21000, { attrs: a('spirits', 6, 750, 46), stock: 10 }],
    ] },
    { name: 'Rum', color: '#7C2D12', unit: 'case', age: 21, items: [
      ['Dark Rum 750 ml x 12', 6000, { attrs: a('spirits', 12, 750, 42.8), quick: true }],
      ['Dark Rum 180 ml x 48', 7200, { attrs: a('spirits', 48, 180, 42.8) }],
      ['White Rum 750 ml x 12', 7800, { attrs: a('spirits', 12, 750, 37.5) }],
      ['Spiced Rum 750 ml x 12', 9600, { attrs: a('spirits', 12, 750, 35) }],
    ] },
    { name: 'Vodka & Gin', color: '#1D4ED8', unit: 'case', age: 21, items: [
      ['Vodka 750 ml x 12', 7800, { attrs: a('spirits', 12, 750, 42.8), quick: true }],
      ['Vodka 180 ml x 48', 9000, { attrs: a('spirits', 48, 180, 42.8) }],
      ['Premium Vodka 750 ml x 12', 15600, { attrs: a('spirits', 12, 750, 40) }],
      ['Flavoured Vodka 750 ml x 12', 9000, { attrs: a('spirits', 12, 750, 37.5) }],
      ['Dry Gin 750 ml x 12', 9600, { attrs: a('spirits', 12, 750, 42.8) }],
      ['Craft Gin 750 ml x 6', 15000, { attrs: a('spirits', 6, 750, 43), stock: 15 }],
    ] },
    { name: 'Brandy & Others', color: '#9A3412', unit: 'case', age: 21, items: [
      ['Brandy 750 ml x 12', 6600, { attrs: a('spirits', 12, 750, 42.8) }],
      ['Brandy 180 ml x 48', 7800, { attrs: a('spirits', 48, 180, 42.8) }],
      ['Tequila 750 ml x 6', 18000, { attrs: a('spirits', 6, 750, 38), stock: 10 }],
      ['Coffee Liqueur 750 ml x 6', 10800, { attrs: a('spirits', 6, 750, 20), stock: 10 }],
    ] },
    { name: 'Wine', color: '#881337', unit: 'case', age: 21, items: [
      ['Red Wine Shiraz 750 ml x 12', 9000, { attrs: a('wine', 12, 750, 13.5) }],
      ['Red Wine Cabernet 750 ml x 12', 10200, { attrs: a('wine', 12, 750, 13.5) }],
      ['White Wine Sauvignon Blanc 750 ml x 12', 9000, { attrs: a('wine', 12, 750, 12.5) }],
      ['White Wine Chenin Blanc 750 ml x 12', 8400, { attrs: a('wine', 12, 750, 12) }],
      ['Rose Wine 750 ml x 12', 8400, { attrs: a('wine', 12, 750, 12) }],
      ['Sparkling Wine Brut 750 ml x 6', 7200, { attrs: a('wine', 6, 750, 12) }],
      ['Port Wine 750 ml x 12', 4800, { attrs: a('wine', 12, 750, 15) }],
    ] },
    { name: 'Cider & seltzer', color: '#65A30D', unit: 'case', age: 21, items: [
      ['Apple Cider 330 ml x 24', 4300, { attrs: a('cider', 24, 330, 5) }],
      ['Hard Seltzer 330 ml x 24', 4300, { attrs: a('cider', 24, 330, 5) }],
      ['Breezer Style RTD 275 ml x 24', 3600, { attrs: a('cider', 24, 275, 4.8) }],
    ] },
    { name: 'Mixers & non-alcoholic', color: '#0EA5E9', unit: 'case', tax: 'GST 40%', costRatio: 0.85, items: [
      ['Club Soda 750 ml x 24', 480, { quick: true }],
      ['Tonic Water 300 ml x 24', 1700],
      ['Ginger Ale 300 ml x 24', 1700],
      ['Cola 750 ml x 24', 1000],
      ['Lemon Soda 750 ml x 24', 900],
      ['Packaged Drinking Water 1 L x 12', 200, { tax: 'GST 5%' }],
      ['Packaged Drinking Water 500 ml x 24', 220, { tax: 'GST 5%' }],
      ['Non-Alcoholic Beer 330 ml x 24', 2600],
      ['Ice Cubes 5 kg Bag', 150, { unit: 'bag', tax: 'GST 5%', stock: 0 }],
      ['Disposable Cups (100)', 120, { unit: 'pack', tax: 'GST 18%' }],
    ] },
  ],
};
