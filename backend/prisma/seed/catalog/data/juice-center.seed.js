/**
 * Juice center starter menu (India). Prices in ₹, GST 5% (restaurant service).
 *
 * Fruit by weight: fresh fruit and vegetables are ingredients stocked in kg with a shelf life (each gets a dated
 * opening batch, so the Fruit stock screen shows use-by days), and every juice, shake, smoothie and bowl has a
 * recipe in kg / litres per size, so a Large orange juice takes 900 g of oranges off stock. Boosters take their
 * ingredient off stock too.
 */
const fruit = (name, perKg, kg, shelfLifeDays) => ({ name, unit: 'kg', cost: perKg, stock: kg, attrs: { produce: { shelfLifeDays } } });
const dairy = (name, unit, cost, stock, shelfLifeDays) => ({ name, unit, cost, stock, attrs: shelfLifeDays ? { produce: { shelfLifeDays } } : {} });
const pantry = (name, unit, cost, stock) => ({ name, unit, cost, stock });
/** Regular and Large (1.5×) sizes from one recipe. */
const sizes = (regular, large, rows) => ({
  variants: [['Regular', regular], ['Large', large]],
  variantRecipes: { Regular: rows, Large: rows.map(([n, q]) => [n, Math.round(q * 1.5 * 1000) / 1000]) },
});

export default {
  key: 'JUICE_CENTER', slug: 'juice-center', name: 'Juice center', prefix: 'JC', engine: 'food',
  kind: 'MENU_ITEM', tax: 'GST 5%', costRatio: 0.35,
  ingredients: [
    fruit('Orange', 80, 40, 10), fruit('Mosambi', 60, 40, 10), fruit('Watermelon', 25, 60, 5), fruit('Pineapple', 60, 20, 5),
    fruit('Pomegranate', 160, 15, 14), fruit('Apple', 160, 20, 21), fruit('Black grapes', 90, 10, 5), fruit('Muskmelon', 40, 15, 5),
    fruit('Carrot', 50, 20, 14), fruit('Beetroot', 40, 8, 14), fruit('Sugarcane', 15, 40, 3), fruit('Lemon', 120, 5, 14),
    fruit('Cucumber', 40, 8, 5), fruit('Spinach', 60, 3, 3), fruit('Banana', 50, 15, 4), fruit('Mango', 120, 15, 4),
    fruit('Chikoo', 70, 8, 4), fruit('Strawberries', 300, 4, 3), fruit('Mint', 200, 1, 4), fruit('Ginger', 160, 2, 21),
    { name: 'Tender coconut', unit: 'each', cost: 45, stock: 60, attrs: { produce: { shelfLifeDays: 7 } } },
    dairy('Milk', 'l', 60, 40, 2), dairy('Curd', 'kg', 100, 20, 4), dairy('Vanilla ice cream', 'l', 250, 15),
    pantry('Frozen mixed berries', 'kg', 600, 5), pantry('Sugar', 'kg', 45, 25), pantry('Honey', 'kg', 500, 3), pantry('Chia seeds', 'kg', 600, 2),
    pantry('Whey protein', 'kg', 3000, 2), pantry('Dry fruit mix', 'kg', 900, 3), pantry('Chocolate syrup', 'l', 300, 4), pantry('Coffee powder', 'kg', 800, 2),
    pantry('Peanut butter', 'kg', 400, 3), pantry('Rolled oats', 'kg', 150, 4), pantry('Dates', 'kg', 300, 3), pantry('Rose syrup', 'l', 250, 3),
    pantry('Kokum syrup', 'l', 220, 3), pantry('Falooda sev', 'kg', 200, 2), pantry('Basil seeds', 'kg', 400, 1), pantry('Oreo biscuits', 'kg', 350, 3),
    pantry('Butterscotch ice cream', 'l', 280, 8), pantry('Mango ice cream', 'l', 280, 8), pantry('Chocolate ice cream', 'l', 280, 8), pantry('Kulfi mix', 'l', 300, 6),
  ],
  modifierGroups: [
    { name: 'Sugar level', min: 0, max: 1, options: [['No sugar', 0], ['Less sugar', 0], ['Regular', 0], ['Honey instead', 20, 'Honey', 0.015]] },
    { name: 'Ice', min: 0, max: 1, options: [['With ice', 0], ['No ice', 0], ['Less ice', 0]] },
    { name: 'Boosters', min: 0, max: 3, options: [['Chia seeds', 30, 'Chia seeds', 0.01], ['Whey protein', 80, 'Whey protein', 0.03], ['Ginger shot', 20, 'Ginger', 0.02], ['Dry fruits', 40, 'Dry fruit mix', 0.02], ['Extra ice cream scoop', 40, 'Vanilla ice cream', 0.07]] },
  ],
  categories: [
    { name: 'Fresh Juices', icon: 'citrus', color: '#16A34A', station: 'juice', prep: 3, groups: ['Sugar level', 'Ice'], items: [
      ['Orange Juice', 90, { quick: true, code: 'OJ', ...sizes(90, 130, [['Orange', 0.6]]), instructions: 'Press 600 g oranges (Large 900 g). Strain.' }],
      ['Mosambi Juice', 70, { quick: true, code: 'MOS', ...sizes(70, 100, [['Mosambi', 0.7]]) }],
      ['Watermelon Juice', 70, { quick: true, ...sizes(70, 100, [['Watermelon', 0.5], ['Mint', 0.002]]) }],
      ['Pineapple Juice', 80, sizes(80, 120, [['Pineapple', 0.45]])],
      ['Pomegranate Juice', 120, sizes(120, 170, [['Pomegranate', 0.6]])],
      ['Apple Juice', 110, { recipe: [['Apple', 0.4]] }],
      ['Grape Juice', 90, { recipe: [['Black grapes', 0.35]] }],
      ['Muskmelon Juice', 80, { recipe: [['Muskmelon', 0.45], ['Sugar', 0.015]] }],
      ['Carrot Juice', 70, { recipe: [['Carrot', 0.5], ['Ginger', 0.005]] }],
      ['ABC Juice (Apple Beetroot Carrot)', 120, { quick: true, groups: ['Sugar level', 'Ice', 'Boosters'], recipe: [['Apple', 0.15], ['Beetroot', 0.15], ['Carrot', 0.25]] }],
      ['Sugarcane Juice', 40, { quick: true, groups: ['Ice'], recipe: [['Sugarcane', 0.6], ['Lemon', 0.01], ['Ginger', 0.005]] }],
      ['Mixed Fruit Juice', 100, { recipe: [['Orange', 0.2], ['Pineapple', 0.15], ['Apple', 0.15], ['Pomegranate', 0.1]] }],
      ['Fresh Lime Water', 40, { variants: [['Sweet', 40], ['Salted', 40], ['Mixed', 40]], recipe: [['Lemon', 0.04], ['Sugar', 0.02]] }],
      ['Green Detox (Cucumber Spinach Apple)', 130, { groups: ['Sugar level', 'Ice', 'Boosters'], recipe: [['Cucumber', 0.2], ['Spinach', 0.06], ['Apple', 0.15], ['Lemon', 0.02], ['Ginger', 0.005]] }],
      ['Tender Coconut Water', 60, { groups: [], recipe: [['Tender coconut', 1]] }],
    ] },
    { name: 'Milkshakes', icon: 'milk', color: '#DB2777', station: 'juice', prep: 4, groups: ['Sugar level', 'Boosters'], items: [
      ['Banana Milkshake', 90, { quick: true, recipe: [['Banana', 0.15], ['Milk', 0.25], ['Sugar', 0.02]] }],
      ['Mango Milkshake', 110, { quick: true, recipe: [['Mango', 0.15], ['Milk', 0.25], ['Sugar', 0.02]] }],
      ['Chikoo Milkshake', 100, { recipe: [['Chikoo', 0.15], ['Milk', 0.25], ['Sugar', 0.015]] }],
      ['Strawberry Milkshake', 120, { recipe: [['Strawberries', 0.1], ['Milk', 0.25], ['Vanilla ice cream', 0.05]] }],
      ['Chocolate Milkshake', 120, { recipe: [['Chocolate syrup', 0.04], ['Milk', 0.25], ['Chocolate ice cream', 0.05]] }],
      ['Oreo Milkshake', 140, { recipe: [['Oreo biscuits', 0.04], ['Milk', 0.25], ['Vanilla ice cream', 0.06]] }],
      ['Cold Coffee', 110, { recipe: [['Coffee powder', 0.008], ['Milk', 0.25], ['Sugar', 0.02], ['Vanilla ice cream', 0.03]] }],
      ['Dry Fruit Milkshake', 160, { recipe: [['Dry fruit mix', 0.03], ['Milk', 0.25], ['Dates', 0.02]] }],
      ['Kesar Badam Milk', 120, { recipe: [['Dry fruit mix', 0.02], ['Milk', 0.25], ['Sugar', 0.02]] }],
      ['Butterscotch Milkshake', 120, { recipe: [['Butterscotch ice cream', 0.08], ['Milk', 0.2]] }],
    ] },
    { name: 'Smoothies', icon: 'blender', color: '#7C3AED', station: 'juice', prep: 4, groups: ['Sugar level', 'Boosters'], items: [
      ['Mixed Berry Smoothie', 170, { recipe: [['Frozen mixed berries', 0.12], ['Banana', 0.08], ['Curd', 0.12], ['Honey', 0.01]] }],
      ['Mango Banana Smoothie', 150, { recipe: [['Mango', 0.12], ['Banana', 0.1], ['Curd', 0.12]] }],
      ['Peanut Butter Banana Smoothie', 170, { recipe: [['Peanut butter', 0.03], ['Banana', 0.15], ['Milk', 0.2]] }],
      ['Oats Banana Date Smoothie', 160, { recipe: [['Rolled oats', 0.03], ['Banana', 0.12], ['Dates', 0.03], ['Milk', 0.2]] }],
      ['Green Smoothie', 170, { recipe: [['Spinach', 0.05], ['Banana', 0.1], ['Apple', 0.1], ['Curd', 0.1]] }],
    ] },
    { name: 'Lassi & Coolers', icon: 'cup', color: '#0EA5E9', station: 'juice', prep: 3, groups: ['Sugar level'], items: [
      ['Sweet Lassi', 70, { quick: true, recipe: [['Curd', 0.25], ['Sugar', 0.03]] }],
      ['Mango Lassi', 90, { recipe: [['Curd', 0.2], ['Mango', 0.1], ['Sugar', 0.02]] }],
      ['Masala Chaas', 40, { groups: [], recipe: [['Curd', 0.1], ['Mint', 0.002]] }],
      ['Rose Falooda', 140, { recipe: [['Milk', 0.25], ['Rose syrup', 0.03], ['Falooda sev', 0.02], ['Basil seeds', 0.005], ['Vanilla ice cream', 0.05]] }],
      ['Kesar Pista Falooda', 160, { recipe: [['Milk', 0.25], ['Dry fruit mix', 0.02], ['Falooda sev', 0.02], ['Basil seeds', 0.005], ['Vanilla ice cream', 0.05]] }],
      ['Kokum Sharbat', 50, { recipe: [['Kokum syrup', 0.04]] }],
      ['Jaljeera', 40, { recipe: [['Lemon', 0.02], ['Mint', 0.002]] }],
      ['Virgin Mojito', 120, { groups: ['Ice'], recipe: [['Lemon', 0.03], ['Mint', 0.005], ['Sugar', 0.02]] }],
    ] },
    { name: 'Fruit Bowls & Salads', icon: 'salad', color: '#F97316', station: 'juice', prep: 5, items: [
      ['Seasonal Fruit Bowl', 120, { quick: true, recipe: [['Watermelon', 0.1], ['Pineapple', 0.08], ['Apple', 0.08], ['Banana', 0.05], ['Pomegranate', 0.04]] }],
      ['Fruit Salad with Ice Cream', 150, { recipe: [['Apple', 0.06], ['Banana', 0.05], ['Pineapple', 0.06], ['Pomegranate', 0.03], ['Vanilla ice cream', 0.07]] }],
      ['Fruit Chaat', 90, { recipe: [['Apple', 0.08], ['Banana', 0.06], ['Pomegranate', 0.04], ['Cucumber', 0.05], ['Lemon', 0.005]] }],
      ['Sprouts Salad', 90],
      ['Fruit Custard', 110, { recipe: [['Milk', 0.15], ['Banana', 0.05], ['Apple', 0.05], ['Sugar', 0.02]] }],
    ] },
    { name: 'Ice Cream', icon: 'ice-cream', color: '#F472B6', station: 'juice', prep: 2, items: [
      ['Vanilla Scoop', 60, { recipe: [['Vanilla ice cream', 0.07]] }],
      ['Chocolate Scoop', 70, { recipe: [['Chocolate ice cream', 0.07]] }],
      ['Mango Scoop', 70, { recipe: [['Mango ice cream', 0.07]] }],
      ['Kulfi Stick', 60, { recipe: [['Kulfi mix', 0.08]] }],
    ] },
    { name: 'Bottled Drinks', icon: 'bottle', color: '#2563EB', station: 'juice', prep: 1, kind: 'GOODS', stock: 48, costRatio: 0.6, items: [
      ['Packaged Drinking Water 1 L', 20, { cost: 8 }],
      ['Cold-Pressed Orange Juice 250 ml', 120],
      ['Cold-Pressed ABC Juice 250 ml', 140],
      ['Soft Drink 300 ml', 40, { cost: 28 }],
    ] },
  ],
};
