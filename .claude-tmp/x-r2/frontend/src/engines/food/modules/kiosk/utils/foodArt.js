/** Emoji stand-in for menu items without a photo (landing tiles, item placeholders). */
const RULES = [
  [/burger|slider/i, '🍔'], [/pizza|margherita|pepperoni/i, '🍕'], [/fries|chips|wedges/i, '🍟'], [/hot ?dog/i, '🌭'],
  [/taco|burrito|quesadilla|nacho/i, '🌮'], [/sushi|maki|nigiri/i, '🍣'], [/ramen|noodle|pho|udon|pasta|spaghetti/i, '🍜'],
  [/rice|biryani|curry|bowl/i, '🍛'], [/salad/i, '🥗'], [/chicken|wing|nugget/i, '🍗'], [/steak|beef|ribs/i, '🥩'],
  [/sandwich|sub|wrap|panini|toast/i, '🥪'], [/soup/i, '🍲'], [/egg|breakfast|omelet/i, '🍳'], [/pancake|waffle/i, '🥞'],
  [/cake|brownie|dessert|cheesecake/i, '🍰'], [/ice ?cream|sundae|gelato/i, '🍨'], [/donut|doughnut/i, '🍩'], [/cookie/i, '🍪'],
  [/croissant|pastry|bread|bun/i, '🥐'], [/coffee|latte|espresso|cappuccino|mocha|americano/i, '☕'], [/tea|chai|matcha/i, '🍵'],
  [/juice|smoothie|shake|lassi/i, '🥤'], [/beer|ale|lager/i, '🍺'], [/wine/i, '🍷'], [/cocktail|mojito|margarita/i, '🍹'],
  [/water|soda|cola|drink|lemonade/i, '🥤'], [/fish|prawn|shrimp|seafood/i, '🍤'], [/combo|meal|deal|box/i, '🍱'],
];
export function foodEmoji(name = '') {
  for (const [re, e] of RULES) if (re.test(name)) return e;
  return '🍽️';
}

/** Warm gradients for photo-less tiles, picked by name so an item always gets the same one. */
const GRADIENTS = [
  'linear-gradient(135deg,#f97316,#db2777)', 'linear-gradient(135deg,#facc15,#f97316)', 'linear-gradient(135deg,#22c55e,#0ea5e9)',
  'linear-gradient(135deg,#a855f7,#ec4899)', 'linear-gradient(135deg,#ef4444,#f59e0b)', 'linear-gradient(135deg,#14b8a6,#84cc16)',
];
export function foodGradient(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return GRADIENTS[h % GRADIENTS.length];
}
