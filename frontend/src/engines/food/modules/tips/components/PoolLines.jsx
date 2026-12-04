import { Table } from '../../../../../shared/ui/index.jsx';
import { money } from '../../../../../shared/utils/format.js';

/** Staff lines of a pool preview or a finalized payout. */
export function PoolLines({ lines, currency }) {
  return <Table rows={lines} columns={[
    { key: 'staffName', label: 'Staff' }, { key: 'position', label: 'Position', render: (l) => l.position || '—' },
    { key: 'hours', label: 'Hours', align: 'right', render: (l) => Number(l.hours).toFixed(2) },
    { key: 'directTipsCents', label: 'Own tips', align: 'right', render: (l) => money(l.directTipsCents, currency) },
    { key: 'shareCents', label: 'Pool share', align: 'right', render: (l) => money(l.shareCents, currency) },
    { key: 'totalCents', label: 'Total', align: 'right', render: (l) => <strong>{money(l.totalCents ?? Number(l.directTipsCents) + Number(l.shareCents), currency)}</strong> },
  ]} empty="No staff clocked in during this period." />;
}
