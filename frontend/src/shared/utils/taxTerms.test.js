import { describe, expect, it } from 'vitest';
import { taxTerms } from './taxTerms.js';

describe('taxTerms', () => {
  it('says Tax for every currency (no GST wording)', () => {
    expect(taxTerms({ currency: 'USD' }).tax).toBe('Tax');
    expect(taxTerms({ currency: 'USD' }).taxId).toBe('Tax ID');
    expect(taxTerms('INR').tax).toBe('Tax');
    expect(taxTerms({ currency: 'inr' }).taxId).toBe('Tax ID');
    expect(taxTerms(null).tax).toBe('Tax');
  });
});

describe('taxNotSetUp / taxRowLabel', () => {
  it('flags a catalogue where every rate is 0% (new US business placeholder)', async () => {
    const { taxNotSetUp } = await import('./taxTerms.js');
    expect(taxNotSetUp([{ taxRates: [{ code: 'STATE', rate: 0 }] }, { taxRates: [] }])).toBe(true);
    expect(taxNotSetUp([{ taxRates: [{ code: 'STATE', rate: 8.25 }] }, { taxRates: [] }])).toBe(false);
    expect(taxNotSetUp([{ attributes: { role: 'bag_fee' }, taxRates: [] }])).toBe(false);
    expect(taxNotSetUp([])).toBe(false);
  });
  it('labels inclusive tax', async () => {
    const { taxRowLabel } = await import('./taxTerms.js');
    expect(taxRowLabel('INR', true)).toBe('Tax (incl.)');
    expect(taxRowLabel('USD', false)).toBe('Tax');
  });
});
