import { useState } from 'react';
import { papi } from '../platformApi.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { Button, Card, ErrorText, Input, PageHeader, Spinner, Table } from '../../shared/ui/index.jsx';

/** Maintenance mode and feature flags. Every change is written to the platform audit log by the server. */
export function SystemPage() {
  const m = useApi(() => papi.get('/system/maintenance').then((r) => r.data), []);
  const flags = useApi(() => papi.get('/system/flags').then((r) => r.data), []);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState(null);
  const run = async (fn, after) => { setError(null); try { await fn(); after.reload(); } catch (e) { setError(e); } };
  const on = !!m.data?.enabled;
  return (
    <div className="space-y-4">
      <PageHeader title="System" />
      <ErrorText error={error || m.error || flags.error} />
      <Card title="Maintenance mode" className="max-w-xl">
        {m.loading ? <Spinner /> : <>
          <p className="mb-2 text-sm">{on ? `On: “${m.data.message || 'Scheduled maintenance'}”. Tenant APIs return 503; Platform Admin keeps working.` : 'Off. All tenant APIs are serving normally.'}</p>
          {!on && <Input label="Message shown to users" value={msg} onChange={(e) => setMsg(e.target.value)} />}
          <Button className="mt-2" variant={on ? 'primary' : 'danger'} onClick={() => run(() => papi.put('/system/maintenance', on ? { enabled: false } : { enabled: true, message: msg || undefined }), m)}>{on ? 'Turn off' : 'Turn on'}</Button>
        </>}
      </Card>
      <Card title="Feature flags">{flags.loading ? <Spinner /> : <Table rowKey="key" rows={flags.data || []} columns={[{ key: 'key', label: 'Flag' }, { key: 'description', label: 'Description' }, { key: 'isEnabled', label: 'On', render: (f) => <input type="checkbox" aria-label={`Toggle ${f.key}`} checked={f.isEnabled} onChange={(e) => run(() => papi.put(`/system/flags/${f.key}`, { isEnabled: e.target.checked, description: f.description || undefined, rules: f.rules || {} }), flags)} /> }]} empty="No flags defined." />}</Card>
    </div>
  );
}
