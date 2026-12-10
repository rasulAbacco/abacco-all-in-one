import { describe, expect, it } from 'vitest';
import { BUSINESS_TYPES as T } from '../../../../../shared/config/businessTypes.js';
import { callKey, calloutText, customerColumns, displayName, hasPickupScreen, pickupStage, showsOnPickup } from './pickup.rules.js';

describe('pickup screen rules', () => {
  it('turns the screen on for Fast food, Coffee shop, Juice center, Restaurant and Pub & bar only', () => {
    const on = Object.keys(T).filter((k) => hasPickupScreen(T[k])).sort();
    expect(on).toEqual(['COFFEE_SHOP', 'FAST_FOOD', 'JUICE_CENTER', 'PUB_BAR', 'RESTAURANT']);
  });
  it('numbers counter, takeaway and kiosk orders; never tables, tabs, delivery or kiosk orders brought to a table tent', () => {
    expect(showsOnPickup(T.FAST_FOOD, { orderType: 'DINE_IN' })).toBe(true);
    expect(showsOnPickup(T.FAST_FOOD, { orderType: 'TAKEAWAY', tableId: 't1' })).toBe(false);
    expect(showsOnPickup(T.RESTAURANT, { orderType: 'TAKEAWAY' })).toBe(true);
    expect(showsOnPickup(T.RESTAURANT, { orderType: 'DINE_IN' })).toBe(false);
    expect(showsOnPickup(T.RESTAURANT, { orderType: 'DINE_IN', channel: 'kiosk' })).toBe(true);
    expect(showsOnPickup(T.RESTAURANT, { orderType: 'DINE_IN', channel: 'kiosk', meta: { selfOrder: { tent: '12' } } })).toBe(false);
    expect(showsOnPickup(T.RESTAURANT, { orderType: 'DELIVERY' })).toBe(false);
    expect(showsOnPickup(T.PUB_BAR, { orderType: 'TAB' })).toBe(false);
    expect(showsOnPickup(T.PUB_BAR, { orderType: 'TAKEAWAY' })).toBe(true);
    expect(showsOnPickup(T.SUPERMARKET, { orderType: 'COUNTER' })).toBe(false);
  });
  it('stage: kitchen state first, then the counter\'s manual ready / collected', () => {
    expect(pickupStage({ kitchen: { stage: 'preparing' } })).toBe('preparing');
    expect(pickupStage({ kitchen: { stage: 'ready' } })).toBe('ready');
    expect(pickupStage({ kitchen: { stage: 'served' } })).toBe('collected');
    expect(pickupStage({ kitchen: null, kdsOn: true })).toBe(null);
    expect(pickupStage({ kitchen: null, kdsOn: false })).toBe('preparing');
    expect(pickupStage({ kitchen: null, manual: { readyAt: 'x' } })).toBe('ready');
    expect(pickupStage({ kitchen: { stage: 'ready' }, manual: { collectedAt: 'x' } })).toBe('collected');
  });
  it('speaks the number and the first name from the template', () => {
    expect(calloutText({ callNumber: 42, name: 'Ana' })).toBe('Order 42, Ana, please collect your order');
    expect(calloutText({ callNumber: 7, name: 'Ana' }, { showNames: false })).toBe('Order 7, please collect your order');
    expect(calloutText({ callNumber: 7 }, { voiceTemplate: 'Number {number}{name} is ready' })).toBe('Number 7 is ready');
    expect(displayName('  Ana   Lopez ')).toBe('Ana');
    expect(displayName('')).toBe(null);
  });
  it('customer screen: ready numbers time out, the latest call leads; call key changes on "call again"', () => {
    const now = Date.parse('2026-12-09T12:30:00Z');
    const board = { preparing: [{ orderId: 'p' }], ready: [
      { orderId: 'a', readyAt: '2026-12-09T12:00:00Z' },
      { orderId: 'b', readyAt: '2026-12-09T12:25:00Z' },
      { orderId: 'c', readyAt: '2026-12-09T12:20:00Z', calledAt: '2026-12-09T12:29:00Z', calls: 1 },
    ] };
    const cols = customerColumns(board, { clearReadyAfterMinutes: 20, now });
    expect(cols.ready.map((o) => o.orderId)).toEqual(['c', 'b']);
    expect(customerColumns(board, { clearReadyAfterMinutes: 0, now }).ready).toHaveLength(3);
    expect(callKey(board.ready[2])).not.toBe(callKey({ ...board.ready[2], calls: 0, calledAt: null }));
  });
});
