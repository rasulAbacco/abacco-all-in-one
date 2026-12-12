import { Badge } from '../../../../../shared/ui/index.jsx';
import { STANDING_LABEL } from '../utils/trade.rules.js';

const TONE = { ok: 'green', near_limit: 'amber', over_limit: 'red', overdue: 'red' };

/** Contractor account standing: good, near / over the credit limit, or overdue (with days). */
export function StandingBadge({ account }) {
  const label = account.status === 'overdue' ? `Overdue ${account.overdueDays} d` : STANDING_LABEL[account.status];
  return <Badge tone={TONE[account.status] || 'slate'}>{label}</Badge>;
}
