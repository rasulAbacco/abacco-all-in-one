/**
 * Pure helpers for the menu card screen: food type (veg / non-veg / egg), category tree, kitchen section and
 * filtering + grouping by category. No React here, so they are unit tested on their own.
 */

export const FOOD_TYPES = [
  { value: 'veg', label: 'Veg' },
  { value: 'non_veg', label: 'Non-veg' },
  { value: 'egg', label: 'Egg' },
];
const FOOD_TYPE_VALUES = FOOD_TYPES.map((t) => t.value);

/** product.attributes.foodType wins; older items only carry attributes.veg (catalog seed) or a "vegetarian" diet tag. */
export function foodTypeOf(product) {
  const a = product?.attributes || {};
  if (FOOD_TYPE_VALUES.includes(a.foodType)) return a.foodType;
  if (a.veg === true) return 'veg';
  if (a.veg === false) return 'non_veg';
  if ((a.dietTags || []).some((t) => t === 'vegetarian' || t === 'vegan')) return 'veg';
  return null;
}

/** Attributes to save for a food type; keeps the legacy `veg` flag in step for the POS and printed menus. */
export function foodTypeAttributes(foodType) {
  if (!FOOD_TYPE_VALUES.includes(foodType)) return { foodType: null };
  return { foodType, veg: foodType === 'veg' };
}

/** Category index: by id, top-level parent of any category, children of a top-level category. */
export function categoryIndex(categories = []) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const topOf = (id) => {
    let c = byId.get(id);
    for (let guard = 0; c?.parentId && byId.has(c.parentId) && guard < 10; guard += 1) c = byId.get(c.parentId);
    return c || null;
  };
  const sort = (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name);
  const tops = categories.filter((c) => !c.parentId || !byId.has(c.parentId)).sort(sort);
  const subsOf = (topId) => categories.filter((c) => c.id !== topId && topOf(c.id)?.id === topId).sort(sort);
  const allSubs = categories.filter((c) => c.parentId && byId.has(c.parentId)).sort(sort);
  return { byId, topOf, tops, subsOf, allSubs };
}

/** Kitchen section of an item: its own station, else the station its category (or parent category) is routed to. */
export function kitchenSectionOf(product, { stationsById, routeByCategory, cats }) {
  if (product.stationId) return { station: stationsById.get(product.stationId) || null, inherited: false };
  const own = routeByCategory.get(product.categoryId);
  const top = cats.topOf(product.categoryId);
  const sid = own || (top ? routeByCategory.get(top.id) : null);
  return { station: sid ? stationsById.get(sid) || null : null, inherited: !!sid };
}

export const EMPTY_FILTERS = { q: '', categoryId: '', subCategoryId: '', stationId: '', foodType: '', availability: '', kind: 'menu' };

/** Applies the filter bar. `ctx` = { cats, sectionOf } (sectionOf(product) → { station }). */
export function filterItems(items = [], f = EMPTY_FILTERS, ctx) {
  const q = (f.q || '').trim().toLowerCase();
  return items.filter((p) => {
    if (f.kind === 'menu' && p.kind === 'INGREDIENT') return false;
    if (f.kind === 'ingredient' && p.kind !== 'INGREDIENT') return false;
    if (q && ![p.name, p.sku, p.barcode, p.shortCode, p.plu].some((v) => v && String(v).toLowerCase().includes(q))) return false;
    if (f.categoryId && ctx.cats.topOf(p.categoryId)?.id !== f.categoryId) return false;
    if (f.subCategoryId && p.categoryId !== f.subCategoryId) return false;
    if (f.stationId) {
      const sid = ctx.sectionOf(p).station?.id || 'none';
      if (sid !== f.stationId) return false;
    }
    if (f.foodType && foodTypeOf(p) !== f.foodType) return false;
    if (f.availability === 'available' && !p.isAvailable) return false;
    if (f.availability === 'unavailable' && p.isAvailable) return false;
    return true;
  });
}

/** Groups items under their top-level category (in category order); items without a category go last. */
export function groupByCategory(items = [], cats) {
  const groups = new Map(cats.tops.map((c) => [c.id, { id: c.id, name: c.name, color: c.color, isActive: c.isActive, items: [] }]));
  const none = { id: 'none', name: 'Uncategorised', color: null, isActive: true, items: [] };
  for (const p of items) {
    const top = cats.topOf(p.categoryId);
    (top && groups.get(top.id) ? groups.get(top.id) : none).items.push(p);
  }
  return [...groups.values(), none].filter((g) => g.items.length);
}

export const minutesLabel = (m) => (m === null || m === undefined || m === '' ? '—' : `${m}m`);
