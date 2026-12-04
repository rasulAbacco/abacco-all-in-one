import { useState } from 'react';
import { papi } from '../platformApi.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { dateTime } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';

const ROLES = ['SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'FINANCE', 'VIEWER'];

export function Admins() {
  const list = useApi(() => papi.get('/admins').then((r) => r.data), []);
  const [creating, setCreating] = useState(false);
  const [v, setV] = useState({ name: '', email: '', role: 'SUPPORT', password: '' });
  const [error, setError] = useState(null);
  const run = async (fn) => { setError(null); try { await fn(); list.reload(); return true; } catch (e) { setError(e); return false; } };
  return (
    <div>
      <PageHeader title="Admin users" actions={<Button onClick={() => setCreating(true)}>New admin</Button>} />
      <ErrorText error={error || list.error} />
      {list.loading ? <Spinner /> : <Table rows={list.data || []} columns={[
        { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'role', label: 'Role', render: (a) => a.role.replace('_', ' ').toLowerCase() },
        { key: 'mfaEnabled', label: 'MFA', render: (a) => (a.mfaEnabled ? <Badge tone="green">on</Badge> : <Badge tone="amber">pending</Badge>) },
        { key: 'lastLoginAt', label: 'Last sign-in', render: (a) => dateTime(a.lastLoginAt) },
        { key: 'x', label: '', render: (a) => <div className="flex gap-1">
          <Button size="sm" variant="secondary" onClick={() => run(() => papi.patch(`/admins/${a.id}`, { isActive: !a.isActive }))}>{a.isActive ? 'Disable' : 'Enable'}</Button>
          {a.lockedUntil && <Button size="sm" variant="ghost" onClick={() => run(() => papi.patch(`/admins/${a.id}`, { unlock: true }))}>Unlock</Button>}
          {a.mfaEnabled && <Button size="sm" variant="ghost" onClick={() => run(() => papi.patch(`/admins/${a.id}`, { resetMfa: true }))}>Reset MFA</Button>}
        </div> }]} />}
      <Modal open={creating} title="New admin" onClose={() => setCreating(false)} footer={<Button onClick={async () => { if (await run(() => papi.post('/admins', v))) { setCreating(false); setV({ name: '', email: '', role: 'SUPPORT', password: '' }); } }}>Create</Button>}>
        <div className="grid gap-3">
          <Input label="Name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          <Input label="Email" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
          <Select label="Role" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })} options={ROLES.map((r) => ({ value: r, label: r.replace('_', ' ').toLowerCase() }))} />
          <Input label="Temporary password" type="password" autoComplete="new-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} hint="At least 14 characters. They must set up MFA at first sign-in." />
          <ErrorText error={error} />
        </div>
      </Modal>
    </div>
  );
}
