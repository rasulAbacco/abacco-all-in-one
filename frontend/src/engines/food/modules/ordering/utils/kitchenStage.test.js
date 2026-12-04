import { describe, expect, it } from 'vitest';
import { handOverLabel, kitchenStage, readyToBill } from './kitchenStage.js';

describe('kitchenStage', () => {
  it('follows the KDS stages', () => {
    expect(kitchenStage({ orderType: 'TAKEAWAY', kitchenStatus: 'sent' }).label).toBe('Sent to kitchen');
    expect(kitchenStage({ orderType: 'TAKEAWAY', kitchenStatus: 'accepted' }).label).toBe('Accepted');
    expect(kitchenStage({ orderType: 'TAKEAWAY', kitchenStatus: 'preparing' }).label).toBe('Preparing');
    expect(kitchenStage({ orderType: 'TAKEAWAY', kitchenStatus: 'ready' }).label).toBe('Ready');
    expect(kitchenStage({ orderType: 'TAKEAWAY', kitchenStatus: 'served' }).label).toBe('Served');
  });
  it('says Delivered for delivery orders', () => {
    expect(kitchenStage({ orderType: 'DELIVERY', kitchenStatus: 'served' }).label).toBe('Delivered');
    expect(handOverLabel('DELIVERY')).toBe('Delivered');
    expect(handOverLabel('TAKEAWAY')).toBe('Served');
  });
  it('tells unsent bills from drinks-only bills', () => {
    expect(kitchenStage({ orderType: 'TAKEAWAY', kitchenStatus: null, unsentCount: 2, itemCount: 2 }).label).toBe('Not sent');
    expect(kitchenStage({ orderType: 'TAKEAWAY', kitchenStatus: null, unsentCount: 0, itemCount: 1 }).label).toBe('Open');
  });
  it('is ready to bill once served and unpaid', () => {
    expect(readyToBill({ kitchenStatus: 'served', status: 'OPEN' })).toBe(true);
    expect(readyToBill({ kitchenStatus: 'served', status: 'PAID' })).toBe(false);
    expect(readyToBill({ kitchenStatus: 'ready', status: 'OPEN' })).toBe(false);
  });
});
