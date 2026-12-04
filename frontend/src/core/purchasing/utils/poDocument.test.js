import { describe, expect, it } from 'vitest';
import { poToCsv, poToHtml } from './poDocument.js';

const po = {
  number: 'PO-000007', status: 'ordered', createdAt: '2026-11-30T10:00:00Z', expectedAt: '2026-12-05', reference: 'WK49', notes: 'Deliver <before> 10am',
  supplier: { name: 'Metro, Wholesale', phone: '+91 1', taxId: '29ABC' },
  subtotalCents: 4000, taxCents: 330, totalCents: 4330,
  lines: [{ productName: 'Rice "Basmati"', unit: 'kg', quantity: 12, receivedQty: 0, unitCostCents: 250, taxRate: 5, totalCents: 3000, taxCents: 150 }, { productName: 'Oil', unit: 'l', quantity: 2, receivedQty: 2, unitCostCents: 500, taxRate: 18, totalCents: 1000, taxCents: 180 }],
};

describe('purchase order print and export', () => {
  it('prints supplier, lines, tax per rate and escapes text', () => {
    const html = poToHtml(po, { businessName: 'Demo Restaurant', currency: 'INR' });
    expect(html).toContain('PO-000007');
    expect(html).toContain('Metro, Wholesale');
    expect(html).toContain('Tax 5%');
    expect(html).toContain('Tax 18%');
    expect(html).not.toContain('GST');
    expect(html).toContain('Deliver &lt;before&gt; 10am');
    expect(html).not.toContain('<before>');
  });
  it('exports CSV with quoted cells and totals', () => {
    const csv = poToCsv(po).split('\r\n');
    expect(csv[1]).toBe('Supplier,"Metro, Wholesale"');
    expect(csv).toContain('"Rice ""Basmati""",kg,12,0,2.50,5,30.00,1.50,31.50');
    expect(csv.at(-1)).toBe(',,,,,Total,43.30');
    expect(csv).toContain('Item,Unit,Quantity,Received,Unit cost,Tax %,Amount,Tax,Line total');
  });
  it('says Tax for rupee and dollar businesses alike (no GST wording)', () => {
    expect(poToCsv(po, { currency: 'INR' }).split('\r\n')).toContain('Item,Unit,Quantity,Received,Unit cost,Tax %,Amount,Tax,Line total');
    const usd = poToHtml(po, { businessName: 'Demo Supermarket', currency: 'USD' });
    expect(usd).toContain('Tax 5%');
    expect(usd).not.toContain('GST');
  });
});
