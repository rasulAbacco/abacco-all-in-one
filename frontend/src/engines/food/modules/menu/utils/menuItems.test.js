import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, categoryIndex, filterItems, foodTypeAttributes, foodTypeOf, groupByCategory, kitchenSectionOf } from './menuItems.js';

const cats = categoryIndex([
  { id: 'rice', name: 'Rice & Biryani', sortOrder: 2 },
  { id: 'soup', name: 'Soups', sortOrder: 1 },
  { id: 'biryani', name: 'Biryani', parentId: 'rice', sortOrder: 0 },
]);
const stationsById = new Map([['main', { id: 'main', name: 'Main Kitchen' }], ['wok', { id: 'wok', name: 'Chinese Wok' }]]);
const routeByCategory = new Map([['rice', 'main']]);
const sectionOf = (p) => kitchenSectionOf(p, { stationsById, routeByCategory, cats });
const items = [
  { id: '1', name: 'Veg Biryani', sku: 'DEF-RB-001', categoryId: 'biryani', isAvailable: false, attributes: { veg: true } },
  { id: '2', name: 'Chicken Biryani', sku: 'DEF-RB-002', categoryId: 'biryani', isAvailable: true, attributes: { veg: false } },
  { id: '3', name: 'Tomato Soup', barcode: '890123', categoryId: 'soup', stationId: 'wok', isAvailable: true, attributes: { foodType: 'veg' } },
  { id: '4', name: 'Egg Fried Rice', categoryId: 'rice', isAvailable: true, attributes: { foodType: 'egg' } },
  { id: '5', name: 'Basmati rice', kind: 'INGREDIENT', isAvailable: true, attributes: {} },
  { id: '6', name: 'Water', isAvailable: true, attributes: {} },
];
const run = (f) => filterItems(items, { ...EMPTY_FILTERS, ...f }, { cats, sectionOf }).map((p) => p.id);

describe('food type', () => {
  it('reads foodType, then the legacy veg flag, then diet tags', () => {
    expect(foodTypeOf(items[3])).toBe('egg');
    expect(foodTypeOf(items[0])).toBe('veg');
    expect(foodTypeOf(items[1])).toBe('non_veg');
    expect(foodTypeOf({ attributes: { dietTags: ['vegan'] } })).toBe('veg');
    expect(foodTypeOf({})).toBeNull();
  });
  it('keeps the veg flag in step', () => {
    expect(foodTypeAttributes('egg')).toEqual({ foodType: 'egg', veg: false });
    expect(foodTypeAttributes('veg')).toEqual({ foodType: 'veg', veg: true });
    expect(foodTypeAttributes('')).toEqual({ foodType: null });
  });
});

describe('kitchen section', () => {
  it('uses the item station, else the category route (also from the parent category)', () => {
    expect(sectionOf(items[2])).toEqual({ station: { id: 'wok', name: 'Chinese Wok' }, inherited: false });
    expect(sectionOf(items[0])).toEqual({ station: { id: 'main', name: 'Main Kitchen' }, inherited: true });
    expect(sectionOf(items[5]).station).toBeNull();
  });
});

describe('filters', () => {
  it('hides ingredients by default', () => { expect(run({})).toEqual(['1', '2', '3', '4', '6']); expect(run({ kind: 'ingredient' })).toEqual(['5']); });
  it('searches name, SKU and barcode', () => { expect(run({ q: 'rb-002' })).toEqual(['2']); expect(run({ q: '8901' })).toEqual(['3']); expect(run({ q: 'biryani' })).toEqual(['1', '2']); });
  it('filters by category (incl. sub categories) and sub category', () => { expect(run({ categoryId: 'rice' })).toEqual(['1', '2', '4']); expect(run({ subCategoryId: 'biryani' })).toEqual(['1', '2']); });
  it('filters by kitchen section, food type and availability', () => {
    expect(run({ stationId: 'main' })).toEqual(['1', '2', '4']);
    expect(run({ stationId: 'none' })).toEqual(['6']);
    expect(run({ foodType: 'veg' })).toEqual(['1', '3']);
    expect(run({ availability: 'unavailable' })).toEqual(['1']);
  });
});

describe('grouping', () => {
  it('groups by top-level category in category order, uncategorised last', () => {
    const g = groupByCategory(items.filter((p) => p.kind !== 'INGREDIENT'), cats);
    expect(g.map((x) => [x.name, x.items.map((p) => p.id)])).toEqual([['Soups', ['3']], ['Rice & Biryani', ['1', '2', '4']], ['Uncategorised', ['6']]]);
  });
});
