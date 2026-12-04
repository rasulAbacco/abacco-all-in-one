import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { date, money, toCentsInput } from '../../shared/utils/format.js';
import { Badge, Button, Card, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';
import { useManagerOverride } from '../../shared/pos/ManagerOverride.jsx';
import { ReceiptModal } from '../../shared/pos/Receipt.jsx';

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const ROOM_TONE = { VACANT_CLEAN: 'green', INSPECTED: 'green', OCCUPIED: 'blue', VACANT_DIRTY: 'amber', OUT_OF_ORDER: 'red' };

/** Hotel front desk: today's arrivals/departures/in-house, availability + booking, check-in/out and folio. */
export function FrontDesk() {
  const { ent, can } = useAuth();
  const cur = ent.currency;
  const fd = useApi(() => api.get('/hotel/reservations/front-desk').then((r) => r.data), []);
  const rooms = useApi(() => api.get('/hotel/rooms').then((r) => r.data), []);
  const [book, setBook] = useState(false);
  const [folioFor, setFolioFor] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const roomNo = (id) => rooms.data?.find((r) => r.id === id)?.number || '—';
  const reload = () => { fd.reload(); rooms.reload(); };
  const act = async (id, fn) => { setBusy(id); setError(null); try { const r = await fn(); reload(); return r; } catch (e) { setError(e); } finally { setBusy(null); } };
  if (fd.loading) return <Spinner />;
  const d = fd.data || { arrivals: [], departures: [], inHouse: [] };
  const cols = (actions) => [
    { key: 'number', label: 'Booking', render: (r) => <span className="font-mono">{r.number}</span> }, { key: 'guestName', label: 'Guest' },
    { key: 'room', label: 'Room', render: (r) => roomNo(r.roomId) }, { key: 'dates', label: 'Stay', render: (r) => `${date(r.arrival)} → ${date(r.departure)}` },
    { key: 'a', label: '', render: actions }];
  return (
    <div className="space-y-4">
      <PageHeader title="Front desk" subtitle={d.date ? `Business date ${d.date}` : ''} actions={<>
        {can('hotel.reservation.manage') && <Button onClick={() => setBook(true)}>New booking</Button>}
        {can('hotel.frontdesk.checkin') && <Button variant="secondary" loading={busy === 'audit'} onClick={() => act('audit', () => api.post('/hotel/reservations/night-audit', {}, { idempotent: true }))}>Run night audit</Button>}
      </>} />
      <ErrorText error={error || fd.error} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={`Arrivals · ${d.arrivals.length}`}><Table rows={d.arrivals} columns={cols((r) => <Button size="sm" loading={busy === r.id} onClick={() => act(r.id, () => api.post(`/hotel/reservations/${r.id}/check-in`, {}))}>Check in</Button>)} empty="No arrivals today." /></Card>
        <Card title={`Departures · ${d.departures.length}`}><Table rows={d.departures} columns={cols((r) => <div className="flex gap-1"><Button size="sm" variant="secondary" onClick={() => setFolioFor(r)}>Folio</Button><Button size="sm" loading={busy === r.id} onClick={async () => { const res = await act(r.id, () => api.post(`/hotel/reservations/${r.id}/check-out`, {}, { idempotent: true })); if (res?.data?.order) setReceipt(res.data.order); }}>Check out</Button></div>)} empty="No departures today." /></Card>
      </div>
      <Card title={`In house · ${d.inHouse.length}`}><Table rows={d.inHouse} columns={cols((r) => <Button size="sm" variant="secondary" onClick={() => setFolioFor(r)}>Folio</Button>)} empty="No guests in house." /></Card>
      <Card title="Rooms">
        {rooms.loading ? <Spinner /> : <div className="flex flex-wrap gap-2">{(rooms.data || []).map((r) => <div key={r.id} className="w-24 rounded-xl border p-2 text-center"><div className="font-semibold">{r.number}</div><Badge tone={ROOM_TONE[r.status] || 'slate'}>{r.status.replace('_', ' ').toLowerCase()}</Badge></div>)}</div>}
      </Card>
      {book && <BookingModal currency={cur} onClose={() => setBook(false)} onDone={() => { setBook(false); reload(); }} />}
      {folioFor && <FolioModal reservation={folioFor} currency={cur} onClose={() => setFolioFor(null)} />}
      <ReceiptModal open={!!receipt} order={receipt} business={ent} onClose={() => setReceipt(null)} />
    </div>
  );
}

function BookingModal({ currency, onClose, onDone }) {
  const today = iso(new Date());
  const [q, setQ] = useState({ arrival: today, departure: addDays(today, 1) });
  const avail = useApi(() => (q.departure > q.arrival ? api.get('/hotel/reservations/availability', { query: q }).then((r) => r.data) : Promise.resolve([])), [q.arrival, q.departure]);
  const [g, setG] = useState({ roomTypeId: '', guestName: '', phone: '', email: '', adults: 1, notes: '', source: 'direct' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setError(null);
    try { await api.post('/hotel/reservations', { ...q, roomTypeId: g.roomTypeId, guestName: g.guestName, phone: g.phone || undefined, email: g.email || undefined, adults: Number(g.adults) || 1, source: g.source, notes: g.notes || undefined }, { idempotent: true }); onDone(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title="New booking" onClose={onClose} footer={<Button loading={busy} disabled={!g.roomTypeId || !g.guestName} onClick={save}>Book</Button>}>
      <div className="grid gap-3 sm:grid-cols-2"><Input label="Arrival" type="date" value={q.arrival} onChange={(e) => setQ({ ...q, arrival: e.target.value, departure: e.target.value >= q.departure ? addDays(e.target.value, 1) : q.departure })} /><Input label="Departure" type="date" min={addDays(q.arrival, 1)} value={q.departure} onChange={(e) => setQ({ ...q, departure: e.target.value })} /></div>
      <div className="my-3 grid gap-2 sm:grid-cols-3">{avail.loading ? <Spinner /> : (avail.data || []).map((t) => (
        <button key={t.roomTypeId} disabled={!t.available} onClick={() => setG({ ...g, roomTypeId: t.roomTypeId })} className={`rounded-xl border p-3 text-left text-sm disabled:opacity-40 ${g.roomTypeId === t.roomTypeId ? 'ring-2 ring-[var(--brand)]' : ''}`}>
          <div className="font-semibold">{t.name}</div><div>{money(t.rateCents, currency)} / night · {t.nights} nights</div><div className="text-xs text-slate-500">{t.available} of {t.rooms} free</div>
        </button>))}</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Guest name" value={g.guestName} onChange={(e) => setG({ ...g, guestName: e.target.value })} /><Input label="Phone" value={g.phone} onChange={(e) => setG({ ...g, phone: e.target.value })} />
        <Input label="Email" type="email" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} /><Input label="Adults" type="number" min="1" value={g.adults} onChange={(e) => setG({ ...g, adults: e.target.value })} />
        <Select label="Source" value={g.source} onChange={(e) => setG({ ...g, source: e.target.value })} options={['direct', 'phone', 'walk_in', 'website', 'ota', 'corporate'].map((v) => ({ value: v, label: v.replace('_', ' ') }))} />
        <Input label="Notes" value={g.notes} onChange={(e) => setG({ ...g, notes: e.target.value })} />
      </div>
      <ErrorText error={error || avail.error} />
    </Modal>
  );
}

function FolioModal({ reservation, currency, onClose }) {
  const { can } = useAuth();
  const f = useApi(() => api.get(`/hotel/reservations/${reservation.id}/folio`).then((r) => r.data), [reservation.id]);
  const [line, setLine] = useState({ kind: 'food', description: '', amount: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const override = useManagerOverride();
  const post = async () => {
    setBusy(true); setError(null);
    const cents = line.amount.trim().startsWith('-') ? -toCentsInput(line.amount.replace('-', '')) : toCentsInput(line.amount);
    try { await override.run((headers) => api.post(`/hotel/reservations/${reservation.id}/folio`, { kind: line.kind, description: line.description, amountCents: cents }, { idempotent: true, headers })); setLine({ kind: 'food', description: '', amount: '' }); f.reload(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title={`Folio · ${reservation.guestName}`} onClose={onClose}>
      {f.loading ? <Spinner /> : f.data && <>
        <Table rows={f.data.lines} columns={[{ key: 'postedOn', label: 'Date', render: (l) => date(l.postedOn) }, { key: 'kind', label: 'Type' }, { key: 'description', label: 'Description' }, { key: 'amountCents', label: 'Amount', align: 'right', render: (l) => money(l.amountCents, currency) }]} empty="No charges yet." />
        <div className="mt-2 text-right font-semibold">Balance {money(f.data.balanceCents, currency)}</div>
        {f.data.status === 'open' && can('hotel.folio.post') && <div className="mt-3 grid items-end gap-2 sm:grid-cols-4">
          <Select label="Type" value={line.kind} onChange={(e) => setLine({ ...line, kind: e.target.value })} options={['food', 'minibar', 'laundry', 'phone', 'service', 'other', 'adjustment'].map((v) => ({ value: v, label: v }))} />
          <Input label="Description" value={line.description} onChange={(e) => setLine({ ...line, description: e.target.value })} />
          <Input label="Amount" inputMode="decimal" value={line.amount} onChange={(e) => setLine({ ...line, amount: e.target.value })} hint="Negative for a credit" />
          <Button loading={busy} disabled={line.description.trim().length < 2 || !line.amount} onClick={post}>Post charge</Button>
        </div>}
      </>}
      <ErrorText error={error || f.error} />
      {override.modal}
    </Modal>
  );
}
