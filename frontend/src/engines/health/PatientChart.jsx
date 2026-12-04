import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { date, dateTime } from '../../shared/utils/format.js';
import { Badge, Button, Card, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';

const SOAP = ['subjective', 'objective', 'assessment', 'plan'];
const RECORD_FORMS = {
  tooth_chart: { module: 'toothChart', label: 'Tooth chart', fields: ['tooth', 'surface', 'condition'] },
  injectable: { module: 'injectables', label: 'Injectable', fields: ['product', 'units', 'site', 'lot'] },
  lab_result: { module: 'labResults', label: 'Lab result', fields: ['test', 'value', 'unit', 'range'] },
  vitals: { module: 'encounters', label: 'Vitals', fields: ['bp', 'pulse', 'temp', 'spo2'] },
  immunization: { module: 'encounters', label: 'Immunization', fields: ['vaccine', 'dose', 'lot', 'site'] },
};

/**
 * Patient chart. Users without clinical access but holding break-glass can open it by giving a reason;
 * that access is logged and visible in the PHI access log.
 */
export function PatientChart() {
  const { id } = useParams();
  const { can } = useAuth();
  const [reason, setReason] = useState(null);
  const needsGlass = !can('health.record.view') && can('health.breakglass');
  const chart = useApi(() => (needsGlass && !reason ? Promise.resolve(null) : api.get(`/health/patients/${id}/chart`, { headers: reason ? { 'X-Break-Glass-Reason': reason } : {} }).then((r) => r.data)), [id, reason]);
  if (needsGlass && !reason) return <BreakGlass onReason={setReason} />;
  if (chart.loading) return <Spinner />;
  if (!chart.data) return <ErrorText error={chart.error} />;
  return <Chart data={chart.data} reload={chart.reload} canWrite={can('health.record.write')} />;
}

function BreakGlass({ onReason }) {
  const [r, setR] = useState('');
  return (
    <Card title="Emergency access" className="max-w-lg">
      <p className="mb-3 text-sm text-slate-600">You do not normally have access to clinical records. In an emergency you can open this chart; your reason and every section you view are logged for the privacy officer.</p>
      <Input label="Reason" value={r} onChange={(e) => setR(e.target.value)} />
      <Button className="mt-3" variant="danger" disabled={r.trim().length < 5} onClick={() => onReason(r.trim())}>Open chart (break glass)</Button>
    </Card>
  );
}

function Chart({ data, reload, canWrite }) {
  const { hasModule } = useAuth();
  const p = data.patient;
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [rec, setRec] = useState(null);
  const run = async (fn) => { setError(null); try { await fn(); reload(); } catch (e) { setError(e); } };
  const openEnc = data.encounters.find((e) => e.status === 'open');
  return (
    <div className="space-y-4">
      <PageHeader title={`${p.firstName} ${p.lastName}`} subtitle={`MRN ${p.mrn} · born ${date(p.dateOfBirth)} · ${p.sex || ''}`} actions={canWrite && <>
        {!openEnc && <Button onClick={() => run(() => api.post('/health/encounters', { patientId: p.id }))}>Start visit</Button>}
        {openEnc && <Button variant="secondary" onClick={() => setNote({ encounterId: openEnc.id, content: Object.fromEntries(SOAP.map((k) => [k, ''])) })}>New SOAP note</Button>}
        {openEnc && <Button variant="secondary" onClick={() => run(() => api.post(`/health/encounters/${openEnc.id}/close`, {}))}>Close visit</Button>}
        <Button variant="secondary" onClick={() => setRec({ kind: Object.keys(RECORD_FORMS).find((k) => hasModule(RECORD_FORMS[k].module)) || 'vitals', data: {} })}>Add record</Button>
      </>} />
      {data.breakGlass && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">Break-glass access: this view is logged.</div>}
      <ErrorText error={error} />
      <div className="flex flex-wrap gap-2">{(p.allergies || []).map((a) => <Badge key={a} tone="red">Allergy: {a}</Badge>)}{(p.alerts || []).map((a) => <Badge key={a} tone="amber">{a}</Badge>)}{p.insurance && <Badge tone="blue">{p.insurance.payer} · {p.insurance.memberId}</Badge>}</div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Notes">
          {!data.notes.length && <p className="text-sm text-slate-500">No notes yet.</p>}
          <div className="space-y-3">{data.notes.map((n) => (
            <article key={n.id} className="rounded-xl border p-3 text-sm">
              <div className="mb-1 flex items-center gap-2"><Badge tone={n.status === 'signed' ? 'green' : n.status === 'draft' ? 'amber' : 'slate'}>{n.status}</Badge><span className="text-xs text-slate-500">{n.kind} · {dateTime(n.signedAt || n.createdAt)}{n.parentNoteId ? ' · addendum' : ''}</span></div>
              {Object.entries(n.content || {}).map(([k, v]) => v ? <p key={k}><span className="font-medium capitalize">{k}:</span> {v}</p> : null)}
              {canWrite && n.status === 'draft' && <div className="mt-2 flex gap-2"><Button size="sm" variant="secondary" onClick={() => setNote({ id: n.id, content: n.content })}>Edit</Button><Button size="sm" onClick={() => run(() => api.post(`/health/notes/${n.id}/sign`, {}))}>Sign</Button></div>}
              {canWrite && n.status === 'signed' && !n.parentNoteId && <Button className="mt-2" size="sm" variant="ghost" onClick={() => setNote({ addendumTo: n.id, content: { addendum: '' } })}>Add addendum</Button>}
            </article>))}</div>
        </Card>
        <div className="space-y-4">
          <Card title="Visits"><Table rows={data.encounters} columns={[{ key: 'startedAt', label: 'Started', render: (e) => dateTime(e.startedAt) }, { key: 'kind', label: 'Kind' }, { key: 'status', label: 'Status' }]} empty="No visits." /></Card>
          <Card title="Records"><Table rows={data.records} columns={[{ key: 'createdAt', label: 'Date', render: (r) => date(r.createdAt) }, { key: 'kind', label: 'Kind' }, { key: 'data', label: 'Details', render: (r) => Object.entries(r.data || {}).map(([k, v]) => `${k}: ${v}`).join(' · ') }]} empty="No records." /></Card>
          {data.plans?.length > 0 && <Card title="Treatment plans"><Table rows={data.plans} columns={[{ key: 'title', label: 'Plan' }, { key: 'status', label: 'Status' }]} /></Card>}
          {data.consents?.length > 0 && <Card title="Consents"><Table rows={data.consents} columns={[{ key: 'kind', label: 'Consent' }, { key: 'status', label: 'Status' }, { key: 'signedAt', label: 'Signed', render: (c) => date(c.signedAt) }]} /></Card>}
        </div>
      </div>
      {note && <NoteModal state={note} onClose={() => setNote(null)} onSave={(content) => run(async () => {
        if (note.id) await api.patch(`/health/notes/${note.id}`, { content });
        else if (note.addendumTo) await api.post(`/health/notes/${note.addendumTo}/addendum`, { content });
        else await api.post(`/health/encounters/${note.encounterId}/notes`, { kind: 'SOAP', content });
        setNote(null);
      })} />}
      {rec && <Modal open title="Add record" onClose={() => setRec(null)} footer={<Button onClick={() => run(async () => { await api.post(`/health/patients/${p.id}/records`, { kind: rec.kind, data: rec.data, encounterId: openEnc?.id }); setRec(null); })}>Save</Button>}>
        <Select label="Kind" value={rec.kind} onChange={(e) => setRec({ kind: e.target.value, data: {} })} options={Object.entries(RECORD_FORMS).filter(([, f]) => hasModule(f.module)).map(([k, f]) => ({ value: k, label: f.label }))} />
        <div className="mt-3 grid grid-cols-2 gap-2">{RECORD_FORMS[rec.kind].fields.map((f) => <Input key={f} label={f} value={rec.data[f] || ''} onChange={(e) => setRec({ ...rec, data: { ...rec.data, [f]: e.target.value } })} />)}</div>
        {rec.kind === 'tooth_chart' && <p className="mt-2 text-xs text-slate-500">Universal numbering: 1–32 permanent, A–T primary.</p>}
        <ErrorText error={error} />
      </Modal>}
    </div>
  );
}

function NoteModal({ state, onClose, onSave }) {
  const [c, setC] = useState(state.content);
  const filled = Object.values(c).some((v) => String(v).trim());
  return (
    <Modal open wide title={state.addendumTo ? 'Addendum' : state.id ? 'Edit draft note' : 'New SOAP note'} onClose={onClose} footer={<Button disabled={!filled} onClick={() => onSave(Object.fromEntries(Object.entries(c).filter(([, v]) => String(v).trim())))}>Save draft</Button>}>
      <div className="grid gap-3">{Object.keys(c).map((k) => <label key={k} className="block text-sm"><span className="mb-1 block font-medium capitalize">{k}</span><textarea className="w-full rounded-xl border px-3 py-2" rows={3} value={c[k]} onChange={(e) => setC({ ...c, [k]: e.target.value })} /></label>)}</div>
      <p className="mt-2 text-xs text-slate-500">Signed notes cannot be edited; corrections are added as addenda.</p>
    </Modal>
  );
}
