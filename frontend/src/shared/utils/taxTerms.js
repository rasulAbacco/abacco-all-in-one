/**
 * Words for tax by where the business trades. India (₹) says GST and GSTIN; everywhere else (US first) says Tax and
 * Tax ID. Only labels change: the maths is the same tax-rate engine for every country.
 */
const IN = { tax: 'GST', taxId: 'GSTIN', taxIdField: 'GSTIN / Tax ID', rates: [0, 5, 18, 40] };
const DEFAULT = { tax: 'Tax', taxId: 'Tax ID', taxIdField: 'Tax ID', rates: [0, 4, 5, 6, 6.25, 7, 7.25, 8, 8.25, 8.875, 10] };

export function taxTerms(entOrCurrency) {
  const currency = typeof entOrCurrency === 'string' ? entOrCurrency : entOrCurrency?.currency;
  return String(currency || '').toUpperCase() === 'INR' ? IN : DEFAULT;
}
