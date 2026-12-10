/**
 * Coffee shop / café starter menu (India). Prices in ₹, GST 5% (restaurant service).
 * Coffee and tea drinks have a recipe per size (beans in kg, milk in litres), and the milk, extra shot and syrup
 * choices take their own ingredient off stock.
 */
const ing = (name, unit, cost, stock) => ({ name, unit, cost, stock });
const shot = 0.009; // 9 g of beans per espresso shot

export default {
  key: 'COFFEE_SHOP', slug: 'coffee-shop', name: 'Coffee shop', prefix: 'CAF', engine: 'food',
  kind: 'MENU_ITEM', tax: 'GST 5%', costRatio: 0.3,
  ingredients: [
    ing('Espresso beans', 'kg', 1400, 8), ing('Filter coffee powder', 'kg', 600, 4), ing('Milk', 'l', 60, 60), ing('Oat milk', 'l', 250, 8),
    ing('Almond milk', 'l', 300, 6), ing('Soy milk', 'l', 180, 6), ing('Tea leaves', 'kg', 400, 3), ing('Green tea bags', 'each', 6, 200),
    ing('Chocolate sauce', 'l', 350, 5), ing('Vanilla syrup', 'l', 600, 3), ing('Caramel syrup', 'l', 600, 3), ing('Hazelnut syrup', 'l', 600, 3),
    ing('Whipped cream', 'l', 400, 4), ing('Vanilla ice cream', 'l', 250, 8), ing('Sugar', 'kg', 45, 15), ing('Peach iced tea syrup', 'l', 400, 3),
  ],
  modifierGroups: [
    { name: 'Milk', min: 0, max: 1, options: [['Regular milk', 0], ['Skimmed milk', 0], ['Oat milk', 60, 'Oat milk', 0.2], ['Almond milk', 60, 'Almond milk', 0.2], ['Soy milk', 50, 'Soy milk', 0.2]] },
    { name: 'Coffee extras', min: 0, max: 3, options: [['Extra shot', 50, 'Espresso beans', shot], ['Vanilla syrup', 40, 'Vanilla syrup', 0.015], ['Caramel syrup', 40, 'Caramel syrup', 0.015], ['Hazelnut syrup', 40, 'Hazelnut syrup', 0.015], ['Whipped cream', 40, 'Whipped cream', 0.03]] },
    { name: 'Make it', min: 0, max: 1, options: [['Hot', 0], ['Iced', 20], ['Blended', 40]] },
    { name: 'Sugar', min: 0, max: 1, options: [['No sugar', 0], ['Less sugar', 0], ['Regular sugar', 0], ['Sugar-free sweetener', 0]] },
    { name: 'Sandwich bread', min: 0, max: 1, options: [['White', 0], ['Brown', 0], ['Multigrain', 30]] },
  ],
  categories: [
    { name: 'Hot Coffee', icon: 'coffee', color: '#7C4A2D', station: 'barista', prep: 4, groups: ['Milk', 'Coffee extras', 'Sugar'], items: [
      ['Espresso', 120, { quick: true, code: 'ESP', groups: ['Coffee extras', 'Sugar'], variants: [['Single', 120], ['Double', 160]], variantRecipes: { Single: [['Espresso beans', shot]], Double: [['Espresso beans', 2 * shot]] }, instructions: 'Grind 9 g per shot, pull 25–30 s.' }],
      ['Americano', 150, { quick: true, groups: ['Coffee extras', 'Sugar'], variants: [['Regular', 150], ['Large', 190]], variantRecipes: { Regular: [['Espresso beans', 2 * shot]], Large: [['Espresso beans', 3 * shot]] } }],
      ['Cappuccino', 180, { quick: true, code: 'CAP', variants: [['Regular', 180], ['Large', 220]], variantRecipes: { Regular: [['Espresso beans', 2 * shot], ['Milk', 0.12]], Large: [['Espresso beans', 2 * shot], ['Milk', 0.18]] }, instructions: 'Double shot, then 1/3 steamed milk, 2/3 foam.' }],
      ['Cafe Latte', 190, { quick: true, code: 'LAT', groups: ['Make it', 'Milk', 'Coffee extras', 'Sugar'], variants: [['Regular', 190], ['Large', 230]], variantRecipes: { Regular: [['Espresso beans', 2 * shot], ['Milk', 0.2]], Large: [['Espresso beans', 3 * shot], ['Milk', 0.28]] } }],
      ['Flat White', 200, { recipe: [['Espresso beans', 2 * shot], ['Milk', 0.12]] }],
      ['Cafe Mocha', 220, { groups: ['Make it', 'Milk', 'Coffee extras', 'Sugar'], variants: [['Regular', 220], ['Large', 260]], variantRecipes: { Regular: [['Espresso beans', 2 * shot], ['Milk', 0.18], ['Chocolate sauce', 0.025]], Large: [['Espresso beans', 3 * shot], ['Milk', 0.25], ['Chocolate sauce', 0.035]] } }],
      ['Caramel Macchiato', 230, { recipe: [['Espresso beans', 2 * shot], ['Milk', 0.2], ['Caramel syrup', 0.02]] }],
      ['South Indian Filter Coffee', 90, { quick: true, recipe: [['Filter coffee powder', 0.012], ['Milk', 0.12], ['Sugar', 0.01]] }],
      ['Hazelnut Latte', 230, { recipe: [['Espresso beans', 2 * shot], ['Milk', 0.2], ['Hazelnut syrup', 0.02]] }],
    ] },
    { name: 'Cold Coffee', icon: 'ice', color: '#1E3A8A', station: 'barista', prep: 5, groups: ['Milk', 'Coffee extras', 'Sugar'], items: [
      ['Iced Americano', 170, { groups: ['Coffee extras', 'Sugar'], recipe: [['Espresso beans', 2 * shot]] }],
      ['Iced Latte', 210, { recipe: [['Espresso beans', 2 * shot], ['Milk', 0.2]] }],
      ['Classic Cold Coffee', 190, { quick: true, code: 'CC', recipe: [['Espresso beans', 2 * shot], ['Milk', 0.25], ['Sugar', 0.02]] }],
      ['Cold Coffee with Ice Cream', 240, { recipe: [['Espresso beans', 2 * shot], ['Milk', 0.22], ['Vanilla ice cream', 0.07]] }],
      ['Cold Brew', 220, { groups: ['Sugar'], recipe: [['Espresso beans', 0.025]], instructions: 'Steep coarse grounds 16 h in cold water; serve over ice.' }],
      ['Caramel Frappe', 260, { recipe: [['Espresso beans', 2 * shot], ['Milk', 0.2], ['Caramel syrup', 0.03], ['Whipped cream', 0.03]] }],
      ['Mocha Frappe', 260, { recipe: [['Espresso beans', 2 * shot], ['Milk', 0.2], ['Chocolate sauce', 0.03], ['Whipped cream', 0.03]] }],
    ] },
    { name: 'Tea & Other Drinks', icon: 'cup', color: '#16A34A', station: 'barista', prep: 4, items: [
      ['Masala Chai', 80, { quick: true, groups: ['Milk', 'Sugar'], recipe: [['Tea leaves', 0.005], ['Milk', 0.1], ['Sugar', 0.01]] }],
      ['Ginger Lemon Honey Tea', 110, { recipe: [['Tea leaves', 0.003]] }],
      ['Green Tea', 100, { recipe: [['Green tea bags', 1]] }],
      ['Chai Latte', 170, { groups: ['Make it', 'Milk', 'Sugar'], recipe: [['Tea leaves', 0.006], ['Milk', 0.2]] }],
      ['Hot Chocolate', 200, { groups: ['Make it', 'Milk', 'Coffee extras'], recipe: [['Chocolate sauce', 0.04], ['Milk', 0.22]] }],
      ['Iced Lemon Tea', 150, { groups: ['Sugar'], recipe: [['Tea leaves', 0.004], ['Sugar', 0.02]] }],
      ['Peach Iced Tea', 160, { recipe: [['Tea leaves', 0.004], ['Peach iced tea syrup', 0.03]] }],
      ['Chocolate Shake', 220, { recipe: [['Chocolate sauce', 0.04], ['Milk', 0.22], ['Vanilla ice cream', 0.07]] }],
    ] },
    { name: 'Sandwiches & Wraps', icon: 'sandwich', color: '#CA8A04', station: 'kitchen', prep: 8, items: [
      ['Veg Grilled Sandwich', 160, { veg: true, quick: true, groups: ['Sandwich bread'] }],
      ['Paneer Tikka Sandwich', 210, { veg: true, groups: ['Sandwich bread'] }],
      ['Corn & Cheese Sandwich', 190, { veg: true, groups: ['Sandwich bread'] }],
      ['Chicken Tikka Sandwich', 230, { veg: false, groups: ['Sandwich bread'] }],
      ['Egg Mayo Sandwich', 180, { veg: false, groups: ['Sandwich bread'] }],
      ['Paneer Wrap', 210, { veg: true }],
      ['Chicken Wrap', 230, { veg: false }],
      ['Club Sandwich', 260, { veg: false }],
    ] },
    { name: 'Snacks & Light Bites', icon: 'flame', color: '#F97316', station: 'kitchen', prep: 8, items: [
      ['French Fries', 140, { veg: true }],
      ['Peri Peri Fries', 160, { veg: true }],
      ['Garlic Bread', 150, { veg: true }],
      ['Cheese Garlic Bread', 180, { veg: true }],
      ['Veg Puff', 50, { veg: true, quick: true }],
      ['Chicken Puff', 70, { veg: false }],
      ['Masala Maggi', 110, { veg: true }],
      ['Margherita Pizza (7 inch)', 260, { veg: true, prep: 12 }],
      ['Penne Arrabbiata', 280, { veg: true, prep: 12 }],
      ['Alfredo Pasta', 300, { veg: true, prep: 12 }],
    ] },
    { name: 'Bakery & Desserts', icon: 'croissant', color: '#DB2777', station: 'barista', prep: 1, kind: 'GOODS', costRatio: 0.4, stock: 20, items: [
      ['Butter Croissant', 120, { veg: true, quick: true }],
      ['Chocolate Croissant', 150, { veg: true }],
      ['Chocolate Muffin', 110, { veg: true }],
      ['Blueberry Muffin', 120, { veg: true }],
      ['Chocolate Brownie', 120, { veg: true, quick: true }],
      ['Banana Walnut Cake Slice', 130, { veg: true }],
      ['Red Velvet Pastry', 150, { veg: true }],
      ['Chocolate Truffle Pastry', 150, { veg: true }],
      ['Blueberry Cheesecake Slice', 220, { veg: true }],
      ['Choco Chip Cookie', 60, { veg: true }],
    ] },
    { name: 'Bottled Drinks', icon: 'bottle', color: '#0EA5E9', station: 'barista', prep: 1, kind: 'GOODS', stock: 48, costRatio: 0.55, items: [
      ['Packaged Drinking Water 500 ml', 20, { veg: true, cost: 6 }],
      ['Sparkling Water 300 ml', 90, { veg: true }],
      ['Fruit Juice Tetra 200 ml', 40, { veg: true }],
    ] },
  ],
};
