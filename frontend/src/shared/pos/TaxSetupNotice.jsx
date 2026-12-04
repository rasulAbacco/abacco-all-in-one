import { Link } from 'react-router-dom';
import { taxNotSetUp, taxTerms } from '../utils/taxTerms.js';

/** Amber strip on the POS when every item is taxed at 0%: the bill shows no tax until a rate is set. */
export function TaxSetupNotice({ products, ent, canManage }) {
  if (!taxNotSetUp(products)) return null;
  const word = taxTerms(ent).tax;
  return (
    <div role="status" className="bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
      No {word} is being added: every {word.toLowerCase()} rate on this business is 0%.{' '}
      {canManage ? <Link className="font-semibold underline" to="/settings?section=tax">Set your {word} rate</Link> : `Ask a manager to set the ${word} rate in Settings → Tax.`}
    </div>
  );
}
