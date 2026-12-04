import { describe, expect, it } from 'vitest';
import { taxTerms } from './taxTerms.js';

describe('taxTerms', () => {
  it('says Tax for US dollars and GST for rupees', () => {
    expect(taxTerms({ currency: 'USD' }).tax).toBe('Tax');
    expect(taxTerms({ currency: 'USD' }).taxId).toBe('Tax ID');
    expect(taxTerms('INR').tax).toBe('GST');
    expect(taxTerms({ currency: 'inr' }).taxId).toBe('GSTIN');
    expect(taxTerms(null).tax).toBe('Tax');
  });
});
