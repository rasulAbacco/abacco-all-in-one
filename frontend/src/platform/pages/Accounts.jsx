import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { papi } from '../platformApi.js';
import { usePlatform } from '../PlatformApp.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { date, dateTime } from '../../shared/utils/format.js';
import { Badge, Button, Card, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';
import { Icon } from '../../shared/ui/icons.jsx';

const TONE = { ACTIVE: 'green', SUSPENDED: 'amber', CLOSED: 'red', TRIAL: 'blue', GRACE: 'amber', LIMITED: 'amber', CANCELLED: 'red' };

export function Accounts({ basePath }) {
  const { can } = usePlatform();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const list = useApi(() => papi.get('/accounts', { query: { q: q || undefined, status: status || undefined, limit: 100 } }).then((r) => r.data), [q, status]);
  const [creating, setCreating] = useState(false);
  return (
    <div>
      <PageHeader title="Accounts" actions={<><input aria-label="Search accounts" placeholder="Name or email" className="rounded-xl border px-3 py-2 text-sm" value={q} onChange={(e) => setQ(e.target.value)} /><Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'All' }, ...['ACTIVE', 'SUSPENDED', 'CLOSED'].map((s) => ({ value: s, label: s.toLowerCase() }))]} />{can('accounts.manage') && <Button onClick={() => setCreating(true)}>New account</Button>}</>} />
      <ErrorText error={list.error} />
      {list.loading ? <Spinner /> : <Table rows={list.data || []} onRowClick={(a) => nav(`${basePath}/accounts/${a.id}`)} columns={[
        { key: 'name', label: 'Account' }, { key: 'email', label: 'Owner email' }, { key: 'businesses', label: 'Businesses', align: 'right' },
        { key: 'status', label: 'Status', render: (a) => <Badge tone={TONE[a.status]}>{a.status.toLowerCase()}</Badge> }, { key: 'createdAt', label: 'Created', render: (a) => date(a.createdAt) }]} empty="No accounts." />}
      {creating && <NewAccount onClose={() => setCreating(false)} onDone={() => list.reload()} />}
    </div>
  );
}

function NewAccount({ onClose, onDone }) {
  const [v, setV] = useState({ name: '', ownerName: '', ownerEmail: '', businessType: 'RESTAURANT', businessName: '', currency: 'USD', timezone: 'America/New_York', planKey: 'trial' });
  const [out, setOut] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const f = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  const save = async () => { setBusy(true); setError(null); try { const r = await papi.post('/accounts', { ...v, businessName: v.businessName || v.name }); setOut(r.data); onDone(); } catch (e) { setError(e); } finally { setBusy(false); } };
  return (
    <Modal open wide title="New account" onClose={onClose} footer={!out && <Button loading={busy} onClick={save}>Create</Button>}>
      {out ? <div className="space-y-2 text-sm"><p>Account created. Give the owner this one-time password over a secure channel; they must change it at first sign-in.</p><p className="rounded-lg bg-slate-100 p-3 font-mono">{out.owner.email} · {out.temporaryPassword}</p></div> : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Account name" {...f('name')} /><Input label="Business name" {...f('businessName')} placeholder="Same as account" />
          <Input label="Owner name" {...f('ownerName')} /><Input label="Owner email" type="email" {...f('ownerEmail')} />
          <Select label="Business type" {...f('businessType')} options={Object.entries(BUSINESS_TYPES).map(([k, t]) => ({ value: k, label: t.name }))} />
          <Input label="Plan key" {...f('planKey')} /><Input label="Currency" {...f('currency')} /><Input label="Time zone" {...f('timezone')} />
        </div>)}
      <ErrorText error={error} />
    </Modal>
  );
}

export function AccountDetail() {
  const { id } = useParams();
  const { can } = usePlatform();
  const a = useApi(() => papi.get(`/accounts/${id}`).then((r) => r.data), [id]);
  const [mode, setMode] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  if (a.loading) return <Spinner />;
  if (!a.data) return <ErrorText error={a.error} />;
  const x = a.data;
  const setStatus = async (status) => { setError(null); try { await papi.post(`/accounts/${id}/status`, { status, reason }); setMode(null); setReason(''); a.reload(); } catch (e) { setError(e); } };
  return (
    <div className="space-y-4">
      <PageHeader title={x.name} subtitle={`${x.email || ''} · created ${date(x.createdAt)}`} actions={can('accounts.suspend') && <>
        {x.status === 'ACTIVE' ? <Button variant="danger" onClick={() => setMode('SUSPENDED')}>Suspend</Button> : <Button onClick={() => setMode('ACTIVE')}>Reactivate</Button>}
      </>} />
      <Badge tone={TONE[x.status]}>{x.status.toLowerCase()}</Badge>
      <ErrorText error={error} />
      <Card title="Businesses"><Table rows={x.businesses} columns={[{ key: 'name', label: 'Business' }, { key: 'type', label: 'Type', render: (b) => BUSINESS_TYPES[b.type]?.name || b.type }, { key: 'plan', label: 'Plan', render: (b) => b.subscription?.planId ? b.subscription.planState?.state || b.subscription.status : '—' }, { key: 'sub', label: 'Subscription', render: (b) => (b.subscription ? <Badge tone={TONE[b.subscription.status]}>{b.subscription.status.toLowerCase()}</Badge> : '—') }, { key: 'end', label: 'Period end', render: (b) => date(b.subscription?.currentPeriodEnd) }]} /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Users"><Table rows={x.users || []} columns={[{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'lastLoginAt', label: 'Last sign-in', render: (u) => dateTime(u.lastLoginAt) }]} /></Card>
        <Card title="Recent audit"><Table rows={x.recentAudit || []} columns={[{ key: 'createdAt', label: 'When', render: (r) => dateTime(r.createdAt) }, { key: 'action', label: 'Action' }]} /></Card>
      </div>
      <p className="text-sm"><Link className="inline-flex items-center gap-1 underline" to=".."><Icon name="arrowLeft" className="h-3.5 w-3.5" />All accounts</Link></p>
      <Modal open={!!mode} title={mode === 'SUSPENDED' ? 'Suspend account' : 'Reactivate account'} onClose={() => setMode(null)} footer={<Button variant={mode === 'SUSPENDED' ? 'danger' : 'primary'} disabled={reason.trim().length < 3} onClick={() => setStatus(mode)}>Confirm</Button>}>
        <p className="mb-2 text-sm text-slate-600">{mode === 'SUSPENDED' ? 'All users of this account are blocked until it is reactivated. Data is kept.' : 'Users regain access immediately.'}</p>
        <Input label="Reason (logged)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <ErrorText error={error} />
      </Modal>
    </div>
  );
}
