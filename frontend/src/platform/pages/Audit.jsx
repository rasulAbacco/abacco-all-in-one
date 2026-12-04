import { useState } from 'react';
import { papi } from '../platformApi.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { dateTime } from '../../shared/utils/format.js';
import { Card, ErrorText, Input, PageHeader, Spinner, Stat, Table } from '../../shared/ui/index.jsx';

export function Audit() {
  const [action, setAction] = useState('');
  const log = useApi(() => papi.get('/audit', { query: { action: action || undefined, limit: 200 } }).then((r) => r.data), [action]);
  const sec = useApi(() => papi.get('/security/events').then((r) => r.data).catch(() => null), []);
  return (
    <div className="space-y-4">
      <PageHeader title="Audit log" subtitle="Every Platform Admin action. Append-only." actions={<Input aria-label="Filter by action" placeholder="Action, e.g. account.suspended" value={action} onChange={(e) => setAction(e.target.value)} />} />
      {sec.data && <div className="grid grid-cols-3 gap-3"><Stat label="Failed customer sign-ins" value={sec.data.summary.failedCustomerLogins} /><Stat label="Failed admin sign-ins" value={sec.data.summary.platformFailures} /><Stat label="Impersonations" value={sec.data.summary.impersonations} /></div>}
      <ErrorText error={log.error} />
      <Card>{log.loading ? <Spinner /> : <Table rows={log.data || []} columns={[
        { key: 'createdAt', label: 'When', render: (r) => dateTime(r.createdAt) }, { key: 'admin', label: 'Admin', render: (r) => r.admin?.email || r.platformUserId?.slice(0, 8) || 'system' },
        { key: 'action', label: 'Action' }, { key: 'target', label: 'Target', render: (r) => `${r.targetType || ''} ${r.targetId?.slice(0, 8) || ''}` },
        { key: 'details', label: 'Details', render: (r) => <span className="text-xs text-slate-500">{r.details ? JSON.stringify(r.details).slice(0, 120) : ''}</span> }, { key: 'ip', label: 'IP' }]} empty="No entries." />}</Card>
    </div>
  );
}
