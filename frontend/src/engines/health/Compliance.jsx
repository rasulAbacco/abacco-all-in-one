import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { dateTime } from '../../shared/utils/format.js';
import { Badge, PageHeader, Spinner, Stat, Table, ErrorText } from '../../shared/ui/index.jsx';

/** PHI access log for the privacy officer: who opened which patient section, and every break-glass access. */
export function Compliance() {
  const [glassOnly, setGlassOnly] = useState(false);
  const summary = useApi(() => api.get('/health/compliance/summary').then((r) => r.data), []);
  const log = useApi(() => api.get('/health/compliance/access-log', { query: { breakGlass: glassOnly ? 'true' : undefined, limit: 300 } }).then((r) => r.data), [glassOnly]);
  return (
    <div>
      <PageHeader title="PHI access log" subtitle="Append-only. Entries cannot be edited or deleted." actions={<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={glassOnly} onChange={(e) => setGlassOnly(e.target.checked)} /> Break-glass only</label>} />
      {summary.data && <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(summary.data).filter(([, v]) => typeof v !== 'object').map(([k, v]) => <Stat key={k} label={k.replace(/([A-Z])/g, ' $1').toLowerCase()} value={String(v)} />)}</div>}
      <ErrorText error={log.error || summary.error} />
      {log.loading ? <Spinner /> : <Table rows={log.data || []} columns={[
        { key: 'createdAt', label: 'When', render: (r) => dateTime(r.createdAt) }, { key: 'userName', label: 'User', render: (r) => r.userName || r.userId?.slice(0, 8) },
        { key: 'action', label: 'Action' }, { key: 'section', label: 'Section' }, { key: 'patientId', label: 'Patient', render: (r) => r.patientMrn || r.patientId?.slice(0, 8) || '—' },
        { key: 'breakGlass', label: '', render: (r) => (r.breakGlass ? <Badge tone="red">break glass</Badge> : null) }, { key: 'reason', label: 'Reason' }]} empty="No access recorded." />}
    </div>
  );
}
