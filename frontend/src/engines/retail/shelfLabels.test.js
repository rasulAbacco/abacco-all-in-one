import { describe, expect, it } from 'vitest';
import { barcodeSvg, ean13Bits, shelfLabelsHtml } from './shelfLabels.js';

describe('shelf labels', () => {
  it('encodes EAN-13 (95 modules with guards) and UPC-A as EAN-13 with a leading 0', () => {
    const bits = ean13Bits('4006381333931');
    expect(bits).toHaveLength(95);
    expect(bits.startsWith('101')).toBe(true);
    expect(bits.slice(45, 50)).toBe('01010');
    expect(ean13Bits('036000291452')).toBe(ean13Bits('0036000291452'));
    expect(ean13Bits('SKU0001')).toBeNull();
    expect(barcodeSvg('SKU0001')).toBeNull();
  });
  it('prints name, price, unit price, flags and a barcode, escaping text', () => {
    const html = shelfLabelsHtml([
      { name: 'Milk <1 gal>', priceCents: 429, barcode: '2000000000053', attributes: { organic: true, aisle: '3' } },
      { name: 'Bananas', priceCents: 69, soldByWeight: true, unit: 'lb', plu: '4011' },
    ], { currency: 'USD', businessName: 'Demo' });
    expect(html).toContain('Milk &lt;1 gal&gt;');
    expect(html).toContain('$4.29');
    expect(html).toContain('/ lb');
    expect(html).toContain('PLU 4011');
    expect(html).toContain('Organic');
    expect(html).toContain('<svg');
  });
});
