import { describe, expect, it } from 'vitest';
import { navFor } from './navigation.js';
import { BUSINESS_TYPES } from './businessTypes.js';

const entFor = (type, extra = {}) => ({ engine: BUSINESS_TYPES[type].engine, modules: BUSINESS_TYPES[type].modules, typeConfig: BUSINESS_TYPES[type], labels: BUSINESS_TYPES[type].labels || {}, ...extra });
const all = () => true;
const paths = (items) => items.filter((n) => n.to).map((n) => n.to);

describe('navigation is config-driven per platform', () => {
  it('restaurant gets tables, kitchen display and billing; supermarket does not', () => {
    const r = paths(navFor(entFor('RESTAURANT'), all));
    expect(r).toEqual(expect.arrayContaining(['/pos', '/tables', '/kitchen', '/billing']));
    const s = paths(navFor(entFor('SUPERMARKET'), all));
    expect(s).toContain('/pos');
    expect(s).not.toContain('/tables');
    expect(s).not.toContain('/kitchen');
  });
  it('restaurant gets the food back-office screens; other engines never see them', () => {
    const r = paths(navFor(entFor('RESTAURANT'), all));
    expect(r).toEqual(expect.arrayContaining(['/reservations', '/food/menus', '/food/recipes', '/food/waste', '/food/safety', '/food/tips', '/food/reports', '/food/settings', '/food/kitchen-setup']));
    const s = paths(navFor(entFor('SUPERMARKET'), all));
    for (const p of ['/billing', '/food/menus', '/food/tips', '/food/reports', '/food/settings', '/food/safety']) expect(s).not.toContain(p);
  });
  it('coffee shop gets the counter screens (pickup board, café reports) with café labels; restaurant does not', () => {
    const items = navFor(entFor('COFFEE_SHOP'), all);
    const c = paths(items);
    expect(c).toEqual(expect.arrayContaining(['/pos', '/kitchen', '/pickup', '/food/cafe-reports', '/food/settings', '/loyalty']));
    expect(c).not.toContain('/tables');
    expect(items.find((n) => n.to === '/food/settings').label).toBe('Café settings');
    const r = paths(navFor(entFor('RESTAURANT'), all));
    expect(r).not.toContain('/pickup');
    expect(r).not.toContain('/food/cafe-reports');
    expect(paths(navFor(entFor('JUICE_CENTER'), all))).not.toContain('/pickup');
  });
  it('a waiter sees service screens but not restaurant admin', () => {
    const waiter = (p) => ['orders.order.create', 'food.table.view', 'food.table.manage', 'food.kds.view', 'food.reservation.manage', 'payments.payment.take'].includes(p);
    const items = paths(navFor(entFor('RESTAURANT'), waiter));
    expect(items).toEqual(expect.arrayContaining(['/pos', '/tables', '/kitchen', '/billing', '/reservations']));
    for (const p of ['/food/settings', '/food/tips', '/food/reports', '/food/kitchen-setup', '/food/recipes']) expect(items).not.toContain(p);
  });
  it('health platforms have no POS or product catalog, but do have patients', () => {
    const h = paths(navFor(entFor('DENTAL_CLINIC'), all));
    expect(h).not.toContain('/pos');
    expect(h).not.toContain('/products');
    expect(h).toContain('/health/patients');
  });
  it('hides screens the role lacks permission for', () => {
    const cashier = (p) => ['orders.order.create', 'orders.order.view'].includes(p);
    const items = paths(navFor(entFor('SUPERMARKET'), cashier));
    expect(items).toContain('/pos');
    expect(items).not.toContain('/settings');
    expect(items).not.toContain('/reports');
  });
  it('never leaves an empty section heading', () => {
    const items = navFor(entFor('SUPERMARKET'), (p) => p === 'orders.order.create');
    items.forEach((n, i) => { if (n.section) expect(items[i + 1] && !items[i + 1].section).toBe(true); });
  });
  it('Plan & billing shows only with the subscription permission', () => {
    expect(paths(navFor(entFor('SUPERMARKET'), all))).toContain('/subscription');
    const cashier = (p) => ['orders.order.create', 'orders.order.view'].includes(p);
    expect(paths(navFor(entFor('SUPERMARKET'), cashier))).not.toContain('/subscription');
  });
});

describe('navigation icons', () => {
  it('every menu item names an icon from the shared react-icons set (no emoji)', async () => {
    const { NAV } = await import('./navigation.js');
    const { ICONS } = await import('../ui/icons.jsx');
    for (const n of NAV.filter((x) => x.to)) expect(ICONS[n.icon], `${n.to} icon "${n.icon}"`).toBeTypeOf('function');
  });
});
