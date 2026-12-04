import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Spinner, Stat } from '../../shared/ui/index.jsx';

const TONE = { available: 'green', occupied: 'blue', cleaning: 'amber', maintenance: 'red', reserved: 'violet' };

/** Bed board by ward: admit, transfer and discharge (discharge needs a summary). */
export function Beds() {
  const { can } = useAuth();
  const b = useApi(() => api.get('/health/admissions/beds').then((r) => r.data), []);
  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState(null);
  const [v, setV] = useState({});
  const [q, setQ] = useState('');
  const pts = useApi(() => (q.length >= 2 ? api.get('/health/patients', { query: { q, limit: 8 } }).then((r) => r.data) : Promise.resolve([])), [q]);
  const [error, setError] = useState(null);
  const run = async (fn) => { setError(null); try { await fn(); setSel(null); setMode(null); setV({}); b.reload(); } catch (e) { setError(e); } };
  if (b.loading) return <Spinner />;
  const beds = b.data?.beds || [];
  const wards = [...new Set(beds.map((x) => x.ward))];
  return (
    <div>
      <PageHeader title="Beds" />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">{Object.entries(b.data?.counts || {}).map(([k, n]) => <Stat key={k} label={k} value={n} />)}</div>
      <ErrorText error={error || b.error} />
      {wards.map((w) => (
        <section key={w} className="mb-5"><h2 className="mb-2 text-sm font-semibold uppercase text-slate-500">{w}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">{beds.filter((x) => x.ward === w).map((x) => (
            <button key={x.id} onClick={() => { setSel(x); setMode(x.patient ? 'occupied' : 'free'); }} className="rounded-xl border bg-white p-3 text-left text-sm">
              <div className="flex justify-between font-semibold">{x.code}<Badge tone={TONE[x.status]}>{x.status}</Badge></div>
              {x.patient && <div className="mt-1 text-xs">{x.patient.lastName}, {x.patient.firstName}</div>}
            </button>))}</div>
        </section>))}
      <Modal open={!!sel} title={sel ? `Bed ${sel.code}` : ''} onClose={() => { setSel(null); setMode(null); }}>
        {sel && mode === 'free' && can('health.record.write') && sel.status === 'available' && <div className="grid gap-3">
          <Input label="Find patient" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap gap-2">{(pts.data || []).map((p) => <button key={p.id} onClick={() => setV({ ...v, patientId: p.id })} className={`rounded-xl border px-3 py-1 text-sm ${v.patientId === p.id ? 'bg-[var(--brand)] text-white' : ''}`}>{p.lastName}, {p.firstName}</button>)}</div>
          <Input label="Reason for admission" value={v.reason || ''} onChange={(e) => setV({ ...v, reason: e.target.value })} />
          <Button disabled={!v.patientId || (v.reason || '').trim().length < 2} onClick={() => run(() => api.post('/health/admissions/admit', { patientId: v.patientId, bedId: sel.id, reason: v.reason }))}>Admit</Button>
        </div>}
        {sel && mode === 'free' && sel.status !== 'available' && <Button onClick={() => run(() => api.patch(`/health/admissions/beds/${sel.id}`, { status: 'available' }))}>Mark available</Button>}
        {sel && mode === 'occupied' && can('health.record.write') && <div className="grid gap-3">
          <label className="block text-sm"><span className="mb-1 block font-medium">Discharge summary</span><textarea className="w-full rounded-xl border px-3 py-2" rows={4} value={v.summary || ''} onChange={(e) => setV({ ...v, summary: e.target.value })} /></label>
          <Button variant="danger" disabled={(v.summary || '').trim().length < 5} onClick={() => run(() => api.post('/health/admissions/discharge', { patientId: sel.patientId, summary: v.summary }))}>Discharge</Button>
          <div className="flex flex-wrap gap-2 text-sm">Move to: {beds.filter((x) => x.status === 'available').map((x) => <button key={x.id} className="rounded border px-2" onClick={() => run(() => api.post('/health/admissions/transfer', { patientId: sel.patientId, toBedId: x.id }))}>{x.code}</button>)}</div>
        </div>}
        <ErrorText error={error} />
      </Modal>
    </div>
  );
}
