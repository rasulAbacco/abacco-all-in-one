import { Badge } from '../../../../../shared/ui/index.jsx';

const TONE = { EXPIRED: 'red', TODAY: 'amber', SOON: 'amber', FRESH: 'green', NONE: 'slate' };

/** Use-by status of a produce batch or bottle run: "Past use-by", "Use today", "2 days left", "Fresh". */
export function FreshnessBadge({ status, daysLeft }) {
  const label = status === 'EXPIRED' ? `Past use-by${daysLeft < -1 ? ` (${-daysLeft} days)` : ''}`
    : status === 'TODAY' ? 'Use today'
      : status === 'SOON' ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`
        : status === 'FRESH' ? `${daysLeft} days left` : 'No use-by';
  return <Badge tone={TONE[status] || 'slate'}>{label}</Badge>;
}
