import { describe, expect, it } from 'vitest';
import { comboSchema, fromCombo, juiceWasteSchema, produceSchema, toComboBody, toProduceBody } from './juice.schema.js';

const P = '0193a9d0-0000-7000-8000-000000000001'; const V = '0193a9d0-0000-7000-8000-000000000002'; const Q = '0193a9d0-0000-7000-8000-000000000003';

describe('juice forms', () => {
  it('produce: cost in cents, optional par / opening, shelf life 1–60 days', () => {
    const v = produceSchema.parse({ name: 'Orange', unit: 'kg', cost: '1.80', shelfLifeDays: '7', parQty: '5', openingQty: '' });
    expect(toProduceBody(v)).toEqual({ name: 'Orange', unit: 'kg', costPerUnitCents: 180, shelfLifeDays: 7, parQty: 5 });
    expect(produceSchema.safeParse({ name: 'Kale', unit: 'kg', cost: 1, shelfLifeDays: 0 }).success).toBe(false);
    expect(produceSchema.safeParse({ name: 'Kale', unit: 'lb', cost: 1, shelfLifeDays: 3 }).success).toBe(false);
  });
  it('waste needs an item, a positive quantity and a reason code', () => {
    expect(juiceWasteSchema.safeParse({ productId: P, quantity: '0.5', kind: 'BRUISED' }).success).toBe(true);
    const bad = juiceWasteSchema.safeParse({ productId: '', quantity: 0, kind: 'NOPE' });
    expect(bad.error.issues.map((i) => i.path[0]).sort()).toEqual(['kind', 'productId', 'quantity']);
  });
  it('combo: deal price in cents, picks keep their size, duplicates and all-optional are refused; round-trips for editing', () => {
    const v = comboSchema.parse({ name: 'Two juices', price: '11.99', slots: [{ label: 'Juice', count: 2, options: [{ key: `${P}|${V}`, upcharge: '0' }, { key: `${Q}|`, upcharge: '1' }] }] });
    const body = toComboBody(v);
    expect(body).toEqual({ name: 'Two juices', priceCents: 1199, slots: [{ label: 'Juice', count: 2, optional: false, options: [{ productId: P, variantId: V, upchargeCents: 0 }, { productId: Q, variantId: null, upchargeCents: 100 }] }] });
    expect(fromCombo({ ...body, slots: body.slots }).slots[0].options[1]).toEqual({ key: `${Q}|`, upcharge: '1.00' });
    const dup = comboSchema.safeParse({ name: 'x', price: 5, slots: [{ label: 'Juice', count: 1, options: [{ key: `${P}|${V}` }, { key: `${P}|${V}` }] }] });
    expect(dup.success).toBe(false);
    const allOptional = comboSchema.safeParse({ name: 'x', price: 5, slots: [{ label: 'Snack', count: 1, optional: true, options: [{ key: `${P}|` }] }] });
    expect(allOptional.error.issues[0].message).toMatch(/required/);
    expect(comboSchema.safeParse({ name: 'x', price: 0, slots: [{ label: 'J', count: 1, options: [{ key: `${P}|` }] }] }).success).toBe(false);
  });
});
