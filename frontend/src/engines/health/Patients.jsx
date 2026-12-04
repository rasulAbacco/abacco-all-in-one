import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { date } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';

/** Patient search and registration. PHI comes from the Health DB only; nothing here is cached offline. */
export function Patients() {
  const { can, ent } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const list = useApi(() => api.get('/health/patients', { query: { q: q || undefined, limit: 50 } }).then((r) => r.data), [q]);
  const [creating, setCreating] = useState(false);
  return (
    <div>
      <PageHeader title={ent.labels?.customers || 'Patients'} actions={<><input aria-label="Search patients" placeholder="Name, MRN or phone" className="rounded-xl border px-3 py-2 text-sm" value={q} onChange={(e) => setQ(e.target.value)} />{can('health.patient.manage') && <Button onClick={() => setCreating(true)}>New patient</Button>}</>} />
      <ErrorText error={list.error} />
      {list.loading ? <Spinner /> : <Table rows={list.data || []} onRowClick={(p) => nav(`/health/patients/${p.id}`)} columns={[
        { key: 'mrn', label: 'MRN', render: (p) => <span className="font-mono">{p.mrn}</span> }, { key: 'name', label: 'Name', render: (p) => `${p.lastName}, ${p.firstName}` },
        { key: 'dateOfBirth', label: 'Date of birth', render: (p) => date(p.dateOfBirth) }, { key: 'phone', label: 'Phone' },
        { key: 'alerts', label: 'Alerts', render: (p) => (p.alerts || []).map((a) => <Badge key={a} tone="red">{a}</Badge>) }]} empty="No patients found." />}
      {creating && <NewPatient onClose={() => setCreating(false)} onDone={(p) => nav(`/health/patients/${p.id}`)} />}
    </div>
  );
}

function NewPatient({ onClose, onDone }) {
  const [v, setV] = useState({ firstName: '', lastName: '', dateOfBirth: '', sex: '', phone: '', email: '', allergies: '', payer: '', memberId: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const f = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = { firstName: v.firstName, lastName: v.lastName, dateOfBirth: v.dateOfBirth || undefined, sex: v.sex || undefined, phone: v.phone || undefined, email: v.email || undefined, allergies: v.allergies ? v.allergies.split(',').map((s) => s.trim()).filter(Boolean) : undefined, insurance: v.payer && v.memberId ? { payer: v.payer, memberId: v.memberId } : undefined };
      const r = await api.post('/health/patients', body);
      onDone(r.data);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title="New patient" onClose={onClose} footer={<Button loading={busy} disabled={!v.firstName || !v.lastName} onClick={save}>Register</Button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="First name" {...f('firstName')} /><Input label="Last name" {...f('lastName')} />
        <Input label="Date of birth" type="date" {...f('dateOfBirth')} />
        <Select label="Sex" {...f('sex')} options={[{ value: '', label: '—' }, ...['female', 'male', 'other', 'unknown'].map((x) => ({ value: x, label: x }))]} />
        <Input label="Phone" {...f('phone')} /><Input label="Email" type="email" {...f('email')} />
        <Input label="Allergies (comma separated)" {...f('allergies')} />
        <div className="grid grid-cols-2 gap-2"><Input label="Insurance payer" {...f('payer')} /><Input label="Member ID" {...f('memberId')} /></div>
      </div>
      <p className="mt-2 text-xs text-slate-500">Insurance details are stored encrypted. A possible duplicate (same name and date of birth) is flagged by the server.</p>
      <ErrorText error={error} />
    </Modal>
  );
}
