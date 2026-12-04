import { describe, expect, it } from 'vitest';
import { menuItemSchema, parseOptions, toItemBody, toItemForm } from './menuItem.schema.js';

describe('menu item form', () => {
  it('requires a name and a valid price', () => {
    expect(menuItemSchema.safeParse({ name: '', price: '10' }).success).toBe(false);
    expect(menuItemSchema.safeParse({ name: 'Tea', price: '1.234' }).success).toBe(false);
    expect(menuItemSchema.safeParse({ name: 'Tea', price: '20.50' }).success).toBe(true);
  });
  it('builds a new menu item body with food type and serve time in attributes', () => {
    const v = menuItemSchema.parse({ name: 'Egg Curry', price: '180', foodType: 'egg', prepMinutes: '12', serveMinutes: '3', stationId: '' });
    const b = toItemBody(v);
    expect(b).toMatchObject({ name: 'Egg Curry', priceCents: 18000, prepMinutes: 12, stationId: null, kind: 'MENU_ITEM', trackStock: false, attributes: { foodType: 'egg', veg: false, serveMinutes: 3 } });
    expect(b.openingStock).toBeUndefined();
  });
  it('creates a stock-tracked ingredient with opening stock and a low-stock alert', () => {
    const v = menuItemSchema.parse({ ...toItemForm(null, '', 'INGREDIENT'), name: 'Basmati rice', price: '0', unit: 'kg', openingStock: '25', lowStock: '5' });
    expect(toItemBody(v)).toMatchObject({ kind: 'INGREDIENT', unit: 'kg', trackStock: true, openingStock: 25, lowStockThreshold: 5 });
  });
  it('keeps other attributes and sends the version on edit', () => {
    const p = { id: 'x', version: 4, name: 'Tea', priceCents: 2000, costCents: 0, isAvailable: true, isActive: true, isQuickKey: false, attributes: { calories: 90, veg: true, foodType: 'veg' } };
    const v = menuItemSchema.parse({ ...toItemForm(p, 'veg'), foodType: '' });
    const b = toItemBody(v, p);
    expect(b.version).toBe(4);
    expect(b.kind).toBeUndefined();
    expect(b.attributes).toEqual({ calories: 90, serveMinutes: null });
    expect(toItemForm(p, 'veg').price).toBe('20.00');
  });
  it('parses add-on options', () => {
    expect(parseOptions('Raita, 40\nSalan | 40.5\nNo onion\n\n')).toEqual([{ name: 'Raita', priceCents: 4000 }, { name: 'Salan', priceCents: 4050 }, { name: 'No onion', priceCents: 0 }]);
  });
});
