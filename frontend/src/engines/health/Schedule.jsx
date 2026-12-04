import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api/client.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { time } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';

const NEXT = { SCHEDULED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED'], CONFIRMED: ['CHECKED_IN', 'NO_SHOW', 'CANCELLED'], CHECKED_IN: ['IN_PROGRESS'], IN_PROGRESS: ['COMPLETED'] };
const TONE = { SCHEDULED: 'slate', CONFIRMED: 'blue', CHECKED_IN: 'violet', IN_PROGRESS: 'amber', COMPLETED: 'green', CANCELLED: 'red', NO_SHOW: 'red' };
const label = (s) => s.replace('_', ' ').toLowerCase();

/** Day schedule by provider; book, confirm, check in, start (opens a visit) and complete. */
export function Schedule() {
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [providerId, setProviderId] = useState('');
  const providers = useApi(() => api.get('/health/setup/providers').then((r) => r.data), []);
  const list = useApi(() => api.get('/health/appointments', { query: { date: day, providerId: providerId || undefined } }).then((r) => r.data), [day, providerId]);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState(null);
  const prov = (id) => providers.data?.find((p) => p.id === id)?.name || '—';
  const setStatus = async (a, status) => { setError(null); try { await api.patch(`/health/appointments/${a.id}`, { status }); list.reload(); } catch (e) { setError(e); } };
  return (
    <div>
      <PageHeader title="Schedule" actions={<><Input type="date" aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)} /><Select aria-label="Provider" value={providerId} onChange={(e) => setProviderId(e.target.value)} options={[{ value: '', label: 'All providers' }, ...(providers.data || []).map((p) => ({ value: p.id, label: p.name }))]} /><Button onClick={() => setBooking(true)}>Book</Button></>} />
      <ErrorText error={error || list.error} />
      {list.loading ? <Spinner /> : <Table rows={list.data || []} columns={[
        { key: 'startsAt', label: 'Time', render: (a) => `${time(a.startsAt)}–${time(a.endsAt)}` },
        { key: 'patient', label: 'Patient', render: (a) => <Link className="underline" to={`/health/patients/${a.patient.id}`}>{a.patient.lastName}, {a.patient.firstName}</Link> },
        { key: 'providerId', label: 'Provider', render: (a) => prov(a.providerId) }, { key: 'reason', label: 'Reason' },
        { key: 'status', label: 'Status', render: (a) => <Badge tone={TONE[a.status]}>{label(a.status)}</Badge> },
        { key: 'x', label: '', render: (a) => <div className="flex gap-1">{(NEXT[a.status] || []).map((s) => <Button key={s} size="sm" variant={s === 'CANCELLED' || s === 'NO_SHOW' ? 'ghost' : 'secondary'} onClick={() => setStatus(a, s)}>{label(s)}</Button>)}</div> }]} empty="No appointments this day." />}
      {booking && <BookModal day={day} providers={providers.data || []} onClose={() => setBooking(false)} onDone={() => { setBooking(false); list.reload(); }} />}
    </div>
  );
}

function BookModal({ day, providers, onClose, onDone }) {
  const [q, setQ] = useState('');
  const patients = useApi(() => (q.length >= 2 ? api.get('/health/patients', { query: { q, limit: 10 } }).then((r) => r.data) : Promise.resolve([])), [q]);
  const services = useApi(() => api.get('/health/setup/services').then((r) => r.data), []);
  const [v, setV] = useState({ patientId: '', providerId: providers[0]?.id || '', serviceId: '', time: '09:00', reason: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setError(null);
    try { await api.post('/health/appointments', { patientId: v.patientId, providerId: v.providerId || undefined, serviceId: v.serviceId || undefined, startsAt: new Date(`${day}T${v.time}`).toISOString(), reason: v.reason || undefined }); onDone(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open title={`Book · ${day}`} onClose={onClose} footer={<Button loading={busy} disabled={!v.patientId} onClick={save}>Book</Button>}>
      <div className="grid gap-3">
        <Input label="Find patient" value={q} onChange={(e) => setQ(e.target.value)} hint="Type at least 2 letters" />
        <div className="flex flex-wrap gap-2">{(patients.data || []).map((p) => <button key={p.id} onClick={() => setV({ ...v, patientId: p.id })} className={`rounded-xl border px-3 py-1 text-sm ${v.patientId === p.id ? 'bg-[var(--brand)] text-white' : ''}`}>{p.lastName}, {p.firstName} · {p.mrn}</button>)}</div>
        <Select label="Provider" value={v.providerId} onChange={(e) => setV({ ...v, providerId: e.target.value })} options={providers.map((p) => ({ value: p.id, label: p.name }))} />
        <Select label="Service" value={v.serviceId} onChange={(e) => setV({ ...v, serviceId: e.target.value })} options={[{ value: '', label: '—' }, ...(services.data || []).map((s) => ({ value: s.id, label: `${s.code} ${s.name} (${s.durationMin} min)` }))]} />
        <Input label="Time" type="time" value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} />
        <Input label="Reason" value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} />
      </div>
      <ErrorText error={error} />
    </Modal>
  );
}
