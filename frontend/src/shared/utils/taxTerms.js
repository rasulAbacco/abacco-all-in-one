/**
 * Words for tax: every platform says Tax and Tax ID (Abacco does not use GST wording anywhere). Rupee businesses only
 * get different rate suggestions. The maths is the same tax-rate engine for every country.
 */
const IN = { tax: 'Tax', taxId: 'Tax ID', taxIdField: 'Tax ID', rates: [0, 5, 18, 40] };
const DEFAULT = { tax: 'Tax', taxId: 'Tax ID', taxIdField: 'Tax ID', rates: [0, 4, 5, 6, 6.25, 7, 7.25, 8, 8.25, 8.875, 10] };

export function taxTerms(entOrCurrency) {
  const currency = typeof entOrCurrency === 'string' ? entOrCurrency : entOrCurrency?.currency;
  return String(currency || '').toUpperCase() === 'INR' ? IN : DEFAULT;
}

/**
 * True when nothing on the menu / shelf carries a tax rate above 0% (for example a new US business still on the
 * 0% "State sales tax" placeholder), so the POS can tell the cashier why no tax is added to the bill.
 */
export function taxNotSetUp(products = []) {
  const sellable = products.filter((p) => !p.attributes?.role); // bottle deposits and bag fees are untaxed by design
  if (!sellable.length) return false;
  return !sellable.some((p) => (p.taxRates || []).some((r) => Number(r.rate) > 0));
}

/** Label for the tax row on a bill: "Tax", with "(incl.)" when shelf prices already include it. */
export function taxRowLabel(entOrCurrency, pricesIncludeTax) {
  const word = taxTerms(entOrCurrency).tax;
  return pricesIncludeTax ? `${word} (incl.)` : word;
}
