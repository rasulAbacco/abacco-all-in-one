import { describe, expect, it } from 'vitest';
import { parseLineQty, toTradeBody, tradeAccountSchema } from './trade.schema.js';

describe('trade account form', () => {
  it('turns the credit limit into cents and blanks into nulls', () => {
    const v = tradeAccountSchema.parse({ name: ' Sharma Builders ', company: '', email: '', discountPercent: '10', termsDays: '30', creditLimit: '2,500.50' });
    expect(toTradeBody(v)).toMatchObject({ name: 'Sharma Builders', company: null, email: null, discountPercent: 10, termsDays: 30, creditLimitCents: 250050, isActive: true });
  });
  it('refuses a discount above the trade maximum and bad terms', () => {
    const r = tradeAccountSchema.safeParse({ name: 'X', discountPercent: 60, termsDays: 2.5, creditLimit: '' });
    expect(r.success).toBe(false);
    expect(r.error.issues.map((i) => i.path[0]).sort()).toEqual(['discountPercent', 'termsDays']);
  });
});

describe('line quantity', () => {
  it('takes decimals for cut / weighed items and whole numbers otherwise', () => {
    expect(parseLineQty('2.5', 'm')).toEqual({ quantity: 2.5 });
    expect(parseLineQty('0,375', 'kg')).toEqual({ quantity: 0.375 });
    expect(parseLineQty('1.5', 'each')).toEqual({ error: 'Sold in whole units' });
    expect(parseLineQty('0', 'm').error).toBeTruthy();
    expect(parseLineQty('3', 'each')).toEqual({ quantity: 3 });
  });
});
