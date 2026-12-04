import { papi } from '../platformApi.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { dateTime } from '../../shared/utils/format.js';
import { Badge, Card, ErrorText, PageHeader, Spinner, Table } from '../../shared/ui/index.jsx';

const mb = (b) => (b == null ? '—' : `${(Number(b) / 1048576).toFixed(1)} MB`);

export function Monitoring() {
  const db = useApi(() => papi.get('/monitoring/database').then((r) => r.data), []);
  const jobs = useApi(() => papi.get('/monitoring/jobs', { query: { limit: 50 } }), []);
  const errors = useApi(() => papi.get('/monitoring/errors', { query: { limit: 50 } }), []);
  const usage = useApi(() => papi.get('/monitoring/api-usage', { query: { days: 7 } }).then((r) => r.data), []);
  return (
    <div className="space-y-4">
      <PageHeader title="Monitoring" />
      <div className="grid gap-4 lg:grid-cols-3">
        {db.loading ? <Spinner /> : db.data && ['main', 'health'].map((k) => <Card key={k} title={`${k === 'main' ? 'Main' : 'Health'} database`}>{db.data[k].ok ? <div className="space-y-1 text-sm"><Badge tone="green">up</Badge><div>{db.data[k].latencyMs} ms · {mb(db.data[k].sizeBytes)} · {db.data[k].connections} connections</div></div> : <><Badge tone="red">down</Badge><p className="text-xs">{db.data[k].error}</p></>}</Card>)}
        {db.data && <Card title="Redis"><Badge tone={db.data.redis === 'ready' || db.data.redis?.ok ? 'green' : 'amber'}>{typeof db.data.redis === 'string' ? db.data.redis : db.data.redis?.ok ? 'up' : 'not configured'}</Badge></Card>}
      </div>
      <ErrorText error={db.error || jobs.error || errors.error || usage.error} />
      <Card title="API usage (7 days)">{usage.data && <Table rowKey="day" rows={usage.data.days} columns={[{ key: 'day', label: 'Day' }, { key: 'requests', label: 'Requests', align: 'right' }, { key: 'errors', label: 'Errors', align: 'right' }, { key: 'avgMs', label: 'Avg ms', align: 'right' }]} empty="No traffic recorded." />}</Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Recent jobs">{jobs.data && <Table rows={jobs.data.data} columns={[{ key: 'name', label: 'Job' }, { key: 'status', label: 'Status', render: (j) => <Badge tone={j.status === 'succeeded' || j.status === 'success' ? 'green' : j.status === 'failed' ? 'red' : 'slate'}>{j.status}</Badge> }, { key: 'startedAt', label: 'Started', render: (j) => dateTime(j.startedAt) }, { key: 'error', label: 'Error', render: (j) => <span className="text-xs">{j.error?.slice(0, 80)}</span> }]} empty="No job runs yet." />}</Card>
        <Card title="Recent errors">{errors.data && <Table rows={errors.data.data} columns={[{ key: 'createdAt', label: 'When', render: (e) => dateTime(e.createdAt) }, { key: 'code', label: 'Code' }, { key: 'message', label: 'Message', render: (e) => <span className="text-xs">{e.message?.slice(0, 100)}</span> }]} empty="No errors recorded." />}</Card>
      </div>
    </div>
  );
}
