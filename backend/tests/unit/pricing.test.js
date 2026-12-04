import { describe, expect, it } from 'vitest';
import { computeBill, allocate, splitEqually, changeDue } from '../../src/shared/pricing/pricing.js';

const VAT = [{ code: 'VAT', name: 'VAT', rate: 8 }];
const GST = [{ code: 'CGST', name: 'CGST', rate: 2.5 }, { code: 'SGST', name: 'SGST', rate: 2.5 }];

describe('pricing engine (integer cents)', () => {
  it('exclusive tax on a simple bill', () => {
    const b = computeBill({ lines: [{ quantity: 2, unitPriceCents: 250, taxRates: VAT }, { quantity: 1, unitPriceCents: 300, taxRates: VAT }] });
    expect(b.subtotalCents).toBe(800);
    expect(b.taxCents).toBe(64);
    expect(b.totalCents).toBe(864);
  });

  it('inclusive tax backs tax out of the price (India GST split)', () => {
    const b = computeBill({ lines: [{ quantity: 1, unitPriceCents: 10500, taxRates: GST }], pricesIncludeTax: true });
    expect(b.totalCents).toBe(10500);
    expect(b.taxCents).toBe(500);
    expect(b.taxBreakdown.map((t) => t.code).sort()).toEqual(['CGST', 'SGST']);
    expect(b.taxBreakdown.reduce((s, t) => s + t.taxCents, 0)).toBe(500);
  });

  it('modifiers and line discounts', () => {
    const b = computeBill({ lines: [{ quantity: 2, unitPriceCents: 1000, modifiersCents: 150, discountPercent: 10, taxRates: [] }] });
    expect(b.subtotalCents).toBe(2300);
    expect(b.lineDiscountCents).toBe(230);
    expect(b.totalCents).toBe(2070);
  });

  it('bill discount is allocated across lines and never exceeds the subtotal', () => {
    const b = computeBill({ lines: [{ quantity: 1, unitPriceCents: 333, taxRates: VAT }, { quantity: 1, unitPriceCents: 667, taxRates: [] }], billDiscount: { type: 'amount', value: 100 } });
    expect(b.billDiscountCents).toBe(100);
    expect(b.lines.reduce((s, l) => s + l.billDiscountShareCents, 0)).toBe(100);
    const huge = computeBill({ lines: [{ quantity: 1, unitPriceCents: 500, taxRates: [] }], billDiscount: { type: 'amount', value: 99999 } });
    expect(huge.totalCents).toBe(0);
  });

  it('service charge on the pre-tax net and cash rounding', () => {
    const b = computeBill({ lines: [{ quantity: 1, unitPriceCents: 1003, taxRates: [] }], serviceChargeRate: 10, roundingIncrementCents: 5 });
    expect(b.serviceChargeCents).toBe(100);
    expect(b.totalCents % 5).toBe(0);
    expect(b.totalCents - b.roundingCents).toBe(1103);
  });

  it('weighted items keep 3-decimal quantities', () => {
    const b = computeBill({ lines: [{ quantity: 1.235, unitPriceCents: 499, taxRates: [] }] });
    expect(b.subtotalCents).toBe(616);
  });

  it('allocate / split equally reconcile to the cent', () => {
    expect(allocate(100, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100);
    const parts = splitEqually(1000, 3);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    expect(changeDue(1000, 864)).toBe(136);
  });

  it('tax-per-line sum equals the bill tax', () => {
    const lines = Array.from({ length: 7 }, (_, i) => ({ quantity: i + 1, unitPriceCents: 199 + i * 37, taxRates: VAT }));
    const b = computeBill({ lines, billDiscount: { type: 'percent', value: 7 } });
    expect(b.lines.reduce((s, l) => s + l.taxCents, 0)).toBe(b.taxCents);
    expect(b.lines.reduce((s, l) => s + l.totalCents, 0) + b.serviceChargeCents + b.roundingCents).toBe(b.totalCents);
  });
});
