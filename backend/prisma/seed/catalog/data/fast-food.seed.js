/**
 * Fast food starter menu (India). Prices in ₹, GST 5% (restaurant service). Meal deals are set up in Combo deals.
 * Burgers, chicken, fries, drinks and soft serve have recipes (patties and buns each, fries by weight, syrup and
 * soft-serve mix in litres), so stock comes off as you sell; extra cheese and extra patty take theirs too.
 */
const ing = (name, unit, cost, stock) => ({ name, unit, cost, stock });
export default {
  key: 'FAST_FOOD', slug: 'fast-food', name: 'Fast food', prefix: 'FF', engine: 'food',
  kind: 'MENU_ITEM', tax: 'GST 5%', costRatio: 0.32,
  ingredients: [
    ing('Veg patty', 'each', 18, 150), ing('Aloo tikki patty', 'each', 10, 200), ing('Crispy chicken patty', 'each', 35, 150), ing('Paneer slab', 'each', 30, 60),
    ing('Burger bun', 'each', 6, 400), ing('Cheese slice', 'each', 7, 400), ing('Egg', 'each', 7, 120), ing('Chicken pieces (bone-in)', 'each', 28, 300),
    ing('Boneless chicken strips', 'each', 15, 300), ing('Chicken nuggets', 'each', 8, 400), ing('Veg nuggets', 'each', 6, 200), ing('Tortilla', 'each', 8, 200),
    ing('Frozen fries', 'kg', 180, 60), ing('Frozen onion rings', 'kg', 240, 10), ing('Rice', 'kg', 70, 30), ing('Soft-serve mix', 'l', 120, 40),
    ing('Fountain syrup', 'l', 300, 20), ing('Iced tea syrup', 'l', 280, 8), ing('Milk', 'l', 60, 30),
  ],
  modifierGroups: [
    { name: 'Burger extras', min: 0, max: 4, options: [['Extra cheese', 30, 'Cheese slice', 1], ['Extra patty', 80, 'Veg patty', 1], ['Jalapeños', 20], ['No onion', 0], ['No mayo', 0]] },
    { name: 'Spice level', min: 0, max: 1, options: [['Classic', 0], ['Spicy', 0], ['Extra hot', 0]] },
    { name: 'Dip', min: 0, max: 2, options: [['Ketchup', 0], ['Mayo', 10], ['Peri peri', 15], ['Cheese dip', 30], ['BBQ', 15]] },
    { name: 'Ice', min: 0, max: 1, options: [['Regular ice', 0], ['Less ice', 0], ['No ice', 0]] },
  ],
  categories: [
    { name: 'Burgers', icon: 'burger', color: '#DC2626', station: 'grill', prep: 5, groups: ['Burger extras'], items: [
      ['Classic Veg Burger', 89, { veg: true, quick: true, code: 'VB', recipe: [['Veg patty', 1], ['Burger bun', 1]] }],
      ['Aloo Tikki Burger', 69, { veg: true, quick: true, code: 'AT', recipe: [['Aloo tikki patty', 1], ['Burger bun', 1]] }],
      ['Paneer Burger', 149, { veg: true, recipe: [['Paneer slab', 1], ['Burger bun', 1]] }],
      ['Crispy Chicken Burger', 149, { veg: false, quick: true, code: 'CCB', groups: ['Burger extras', 'Spice level'], recipe: [['Crispy chicken patty', 1], ['Burger bun', 1]] }],
      ['Double Chicken Burger', 219, { veg: false, recipe: [['Crispy chicken patty', 2], ['Burger bun', 1]] }],
      ['Chicken Cheese Burger', 169, { veg: false, recipe: [['Crispy chicken patty', 1], ['Burger bun', 1], ['Cheese slice', 1]] }],
      ['Maharaja Veg Burger', 179, { veg: true, recipe: [['Veg patty', 2], ['Burger bun', 1], ['Cheese slice', 1]] }],
      ['Peri Peri Chicken Burger', 179, { veg: false, groups: ['Burger extras', 'Spice level'], recipe: [['Crispy chicken patty', 1], ['Burger bun', 1]] }],
      ['Egg Burger', 99, { veg: false, recipe: [['Egg', 2], ['Burger bun', 1]] }],
    ] },
    { name: 'Fried Chicken', icon: 'drumstick', color: '#EA580C', station: 'kitchen', prep: 6, groups: ['Spice level', 'Dip'], items: [
      ['Fried Chicken (2 pc)', 199, { veg: false, quick: true, code: 'FC2', recipe: [['Chicken pieces (bone-in)', 2]] }],
      ['Fried Chicken (4 pc)', 379, { veg: false, recipe: [['Chicken pieces (bone-in)', 4]] }],
      ['Chicken Bucket (8 pc)', 699, { veg: false, quick: true, code: 'BKT', recipe: [['Chicken pieces (bone-in)', 8]] }],
      ['Chicken Strips (3 pc)', 179, { veg: false, recipe: [['Boneless chicken strips', 3]] }],
      ['Hot Wings (6 pc)', 229, { veg: false }],
      ['Chicken Popcorn', 149, { veg: false }],
      ['Boneless Chicken (6 pc)', 249, { veg: false, recipe: [['Boneless chicken strips', 6]] }],
      ['Chicken Lollipop (4 pc)', 199, { veg: false }],
    ] },
    { name: 'Wraps & Rolls', icon: 'sandwich', color: '#CA8A04', station: 'kitchen', prep: 5, items: [
      ['Veg Wrap', 129, { veg: true, recipe: [['Veg patty', 1], ['Tortilla', 1]] }],
      ['Paneer Tikka Wrap', 159, { veg: true }],
      ['Chicken Zinger Wrap', 179, { veg: false, quick: true, recipe: [['Crispy chicken patty', 1], ['Tortilla', 1]] }],
      ['Egg Roll', 89, { veg: false }],
      ['Chicken Kathi Roll', 149, { veg: false }],
      ['Paneer Kathi Roll', 139, { veg: true }],
    ] },
    { name: 'Sides', icon: 'flame', color: '#F59E0B', station: 'kitchen', prep: 3, groups: ['Dip'], items: [
      ['French Fries', 89, { veg: true, quick: true, code: 'FR', variants: [['Regular', 89], ['Medium', 109], ['Large', 129]], variantRecipes: { Regular: [['Frozen fries', 0.1]], Medium: [['Frozen fries', 0.13]], Large: [['Frozen fries', 0.17]] } }],
      ['Peri Peri Fries', 109, { veg: true, variants: [['Regular', 109], ['Large', 149]], variantRecipes: { Regular: [['Frozen fries', 0.1]], Large: [['Frozen fries', 0.17]] } }],
      ['Chicken Nuggets (6 pc)', 149, { veg: false, quick: true, recipe: [['Chicken nuggets', 6]] }],
      ['Veg Nuggets (6 pc)', 119, { veg: true, recipe: [['Veg nuggets', 6]] }],
      ['Onion Rings', 99, { veg: true, recipe: [['Frozen onion rings', 0.1]] }],
      ['Coleslaw', 59, { veg: true }],
      ['Cheese Fries', 139, { veg: true, recipe: [['Frozen fries', 0.12], ['Cheese slice', 2]] }],
      ['Masala Wedges', 99, { veg: true }],
      ['Corn Cup', 69, { veg: true }],
    ] },
    { name: 'Rice Bowls', icon: 'bowl', color: '#16A34A', station: 'kitchen', prep: 6, groups: ['Spice level'], items: [
      ['Chicken Rice Bowl', 199, { veg: false, quick: true, recipe: [['Rice', 0.15], ['Boneless chicken strips', 3]] }],
      ['Peri Peri Chicken Rice Bowl', 219, { veg: false, recipe: [['Rice', 0.15], ['Boneless chicken strips', 3]] }],
      ['Paneer Rice Bowl', 189, { veg: true, recipe: [['Rice', 0.15], ['Paneer slab', 1]] }],
      ['Rajma Rice Bowl', 149, { veg: true, recipe: [['Rice', 0.15]] }],
    ] },
    { name: 'Drinks', icon: 'cup', color: '#0EA5E9', station: 'cold', prep: 1, groups: ['Ice'], items: [
      ['Soft Drink', 69, { veg: true, quick: true, code: 'SD', variants: [['Regular', 69], ['Medium', 89], ['Large', 109]], variantRecipes: { Regular: [['Fountain syrup', 0.05]], Medium: [['Fountain syrup', 0.07]], Large: [['Fountain syrup', 0.09]] } }],
      ['Iced Tea', 89, { veg: true, variants: [['Regular', 89], ['Large', 119]], variantRecipes: { Regular: [['Iced tea syrup', 0.05]], Large: [['Iced tea syrup', 0.08]] } }],
      ['Chocolate Shake', 149, { veg: true, recipe: [['Soft-serve mix', 0.2], ['Milk', 0.1]] }],
      ['Cold Coffee', 129, { veg: true }],
      ['Strawberry Shake', 149, { veg: true, recipe: [['Soft-serve mix', 0.2], ['Milk', 0.1]] }],
      ['Oreo Shake', 169, { veg: true, recipe: [['Soft-serve mix', 0.2], ['Milk', 0.1]] }],
      ['Lemonade', 79, { veg: true, variants: [['Regular', 79], ['Large', 99]] }],
      ['Masala Lemon Soda', 79, { veg: true }],
      ['Hot Coffee', 89, { veg: true }],
    ] },
    { name: 'Desserts', icon: 'ice-cream', color: '#DB2777', station: 'cold', prep: 2, items: [
      ['Soft Serve Cone', 39, { veg: true, quick: true, recipe: [['Soft-serve mix', 0.08]] }],
      ['Chocolate Sundae', 99, { veg: true, recipe: [['Soft-serve mix', 0.12]] }],
      ['Brownie Sundae', 139, { veg: true, recipe: [['Soft-serve mix', 0.12]] }],
      ['Choco Lava Cake', 99, { veg: true }],
      ['Oreo Swirl Cup', 119, { veg: true, recipe: [['Soft-serve mix', 0.12]] }],
      ['Apple Pie', 69, { veg: true }],
    ] },
    { name: 'Packaged', icon: 'bottle', color: '#64748B', station: 'cold', prep: 1, kind: 'GOODS', stock: 48, costRatio: 0.55, items: [
      ['Packaged Drinking Water 500 ml', 20, { veg: true, cost: 6 }],
      ['Canned Soft Drink 300 ml', 50, { veg: true }],
      ['Packaged Juice 200 ml', 30, { veg: true }],
      ['Potato Chips 52 g', 20, { veg: true }],
    ] },
  ],
};
