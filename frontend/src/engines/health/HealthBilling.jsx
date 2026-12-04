import { useState } from 'react';
import { api, newKey } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { date, money, toCentsInput } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';
import { Icon } from '../../shared/ui/icons.jsx';

const METHODS = ['CASH', 'CARD', 'CHECK', 'INSURANCE', 'HSA_FSA', 'BANK_TRANSFER', 'OTHER'];
const TONE = { open: 'amber', partially_paid: 'blue', paid: 'green', void: 'red' };

/** Patient invoices (Health DB). Payments carry an idempotency key; only amounts reach the Main DB revenue ledger. */
export function HealthBilling() {
  const { ent } = useAuth();
  const cur = ent.currency;
  const [status, setStatus] = useState('');
  const list = useApi(() => api.get('/health/billing/invoices', { query: { status: status || undefined } }).then((r) => r.data), [status]);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  return (
    <div>
      <PageHeader title="Patient billing" actions={<><Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'All' }, ...Object.keys(TONE).map((s) => ({ value: s, label: s.replace('_', ' ') }))]} /><Button onClick={() => setCreating(true)}>New invoice</Button></>} />
      <ErrorText error={list.error} />
      {list.loading ? <Spinner /> : <Table rows={list.data || []} onRowClick={(i) => setOpenId(i.id)} columns={[
        { key: 'number', label: 'Invoice', render: (i) => <span className="font-mono">{i.number}</span> }, { key: 'createdAt', label: 'Date', render: (i) => date(i.createdAt) },
        { key: 'status', label: 'Status', render: (i) => <Badge tone={TONE[i.status]}>{i.status.replace('_', ' ')}</Badge> },
        { key: 'totalCents', label: 'Total', align: 'right', render: (i) => money(i.totalCents, cur) },
        { key: 'due', label: 'Balance', align: 'right', render: (i) => money(i.totalCents - i.paidCents - i.insuranceCents, cur) }]} empty="No invoices." />}
      {openId && <Invoice id={openId} cur={cur} onClose={() => { setOpenId(null); list.reload(); }} />}
      {creating && <NewInvoice onClose={() => setCreating(false)} onDone={(inv) => { setCreating(false); list.reload(); setOpenId(inv.id); }} />}
    </div>
  );
}

function Invoice({ id, cur, onClose }) {
  const inv = useApi(() => api.get(`/health/billing/invoices/${id}`).then((r) => r.data), [id]);
  const [pay, setPay] = useState({ method: 'CARD', amount: '', payer: 'patient', reference: '' });
  const [key, setKey] = useState(newKey);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const i = inv.data;
  const due = i ? i.totalCents - i.paidCents - i.insuranceCents : 0;
  const submit = async () => {
    setBusy(true); setError(null);
    try { await api.post(`/health/billing/invoices/${id}/payments`, { method: pay.method, amountCents: toCentsInput(pay.amount) || due, payer: pay.payer, reference: pay.reference || undefined }, { headers: { 'Idempotency-Key': key } }); setKey(newKey()); setPay({ ...pay, amount: '', reference: '' }); inv.reload(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title={i ? `Invoice ${i.number}` : 'Invoice'} onClose={onClose}>
      {!i ? <Spinner /> : <>
        <Table rows={i.lines} columns={[{ key: 'description', label: 'Service' }, { key: 'toothNumber', label: 'Tooth' }, { key: 'quantity', label: 'Qty', align: 'right', render: (l) => Number(l.quantity) }, { key: 'totalCents', label: 'Amount', align: 'right', render: (l) => money(l.totalCents ?? l.unitCents * l.quantity, cur) }]} />
        <div className="mt-2 space-y-0.5 text-right text-sm">{i.discountCents > 0 && <div>Discount −{money(i.discountCents, cur)}</div>}{i.insuranceCents > 0 && <div>Insurance {money(i.insuranceCents, cur)}</div>}<div className="font-semibold">Total {money(i.totalCents, cur)} · paid {money(i.paidCents, cur)} · balance {money(due, cur)}</div></div>
        {i.payments?.length > 0 && <p className="mt-2 text-sm text-slate-600">Payments: {i.payments.map((p) => `${p.method.toLowerCase()} ${money(p.amountCents, cur)}`).join(', ')}</p>}
        {due > 0 && i.status !== 'void' && <div className="mt-3 grid items-end gap-2 sm:grid-cols-5">
          <Select label="Method" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} options={METHODS.map((m) => ({ value: m, label: m.replace('_', ' ').toLowerCase() }))} />
          <Select label="Payer" value={pay.payer} onChange={(e) => setPay({ ...pay, payer: e.target.value })} options={['patient', 'insurance', 'guarantor'].map((m) => ({ value: m, label: m }))} />
          <Input label="Amount" inputMode="decimal" placeholder={(due / 100).toFixed(2)} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
          <Input label="Reference" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
          <Button loading={busy} onClick={submit}>Take payment</Button>
        </div>}
      </>}
      <ErrorText error={error || inv.error} />
    </Modal>
  );
}

function NewInvoice({ onClose, onDone }) {
  const [q, setQ] = useState('');
  const patients = useApi(() => (q.length >= 2 ? api.get('/health/patients', { query: { q, limit: 8 } }).then((r) => r.data) : Promise.resolve([])), [q]);
  const services = useApi(() => api.get('/health/setup/services').then((r) => r.data), []);
  const [patientId, setPatientId] = useState('');
  const [lines, setLines] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setError(null);
    try { const r = await api.post('/health/billing/invoices', { patientId, lines: lines.map((l) => ({ serviceId: l.id, quantity: 1, toothNumber: l.tooth || undefined })) }); onDone(r.data); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title="New invoice" onClose={onClose} footer={<Button loading={busy} disabled={!patientId || !lines.length} onClick={save}>Create invoice</Button>}>
      <Input label="Find patient" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="my-2 flex flex-wrap gap-2">{(patients.data || []).map((p) => <button key={p.id} onClick={() => setPatientId(p.id)} className={`rounded-xl border px-3 py-1 text-sm ${patientId === p.id ? 'bg-[var(--brand)] text-white' : ''}`}>{p.lastName}, {p.firstName} · {p.mrn}</button>)}</div>
      <Select label="Add service" value="" onChange={(e) => { const s = services.data.find((x) => x.id === e.target.value); if (s) setLines([...lines, { ...s, key: newKey() }]); }} options={[{ value: '', label: 'Choose a service' }, ...(services.data || []).filter((s) => s.isActive !== false).map((s) => ({ value: s.id, label: `${s.code} ${s.name}` }))]} />
      <ul className="mt-2 text-sm">{lines.map((l) => <li key={l.key} className="flex items-center gap-2 border-b py-1"><span className="flex-1">{l.code} {l.name}</span><input aria-label="Tooth" placeholder="Tooth" className="w-16 rounded border px-1" value={l.tooth || ''} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, tooth: e.target.value } : x)))} /><span className="tabular-nums">{money(l.feeCents)}</span><button className="grid h-7 w-7 place-items-center rounded text-red-600 hover:bg-red-50" aria-label="Remove line" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}><Icon name="x" className="h-4 w-4" /></button></li>)}</ul>
      <ErrorText error={error} />
    </Modal>
  );
}
