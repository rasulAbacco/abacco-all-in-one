import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, ErrorText, PageHeader, Select, Spinner, Table } from '../../../../../shared/ui/index.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { useFoodSettings } from '../../settings/hooks/useFoodSettings.js';
import { flattenTables, useFloor } from '../../tables/hooks/useFloor.js';
import { reservationsApi } from '../api/reservations.api.js';
import { useBookingMutation, useReservations, useWaitlist } from '../hooks/useReservations.js';
import { ReservationFormModal } from '../components/ReservationFormModal.jsx';
import { DepositDialog } from '../components/DepositDialog.jsx';
import { WaitlistPanel } from '../components/WaitlistPanel.jsx';

const TONE = { BOOKED: 'blue', CONFIRMED: 'violet', SEATED: 'amber', COMPLETED: 'green', CANCELLED: 'slate', NO_SHOW: 'red' };
const shift = (iso, days) => new Date(new Date(`${iso}T12:00:00`).getTime() + days * 86400000).toISOString().slice(0, 10);

/** Reservations book: day view, status flow (confirm → seat → complete / no-show / cancel), tables, deposits, waitlist. */
export function ReservationsPage() {
  const { ent } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState('book');
  const [date, setDate] = useState(todayIso());
  const [editing, setEditing] = useState(null); // reservation | 'new'
  const [deposit, setDeposit] = useState(null);
  const [seatTable, setSeatTable] = useState({});
  const settings = useFoodSettings();
  const floor = useFloor();
  const list = useReservations({ date });
  const history = useWaitlist('today');
  const status = useBookingMutation(reservationsApi.setStatus, { onSuccess: (r) => { if (r.status === 'SEATED' && r.orderId) nav(`/pos?table=${r.tableId}&order=${r.orderId}`); } });
  const tables = flattenTables(floor.data || []);
  const tableName = (id) => tables.find((t) => t.id === id)?.name || '—';
  const rows = list.data || [];
  const covers = rows.filter((r) => !['CANCELLED', 'NO_SHOW'].includes(r.status)).reduce((s, r) => s + r.partySize, 0);
  const act = (r, s) => status.mutate({ id: r.id, status: s, ...(s === 'SEATED' && seatTable[r.id] ? { tableId: seatTable[r.id] } : {}) });

  return (
    <div>
      <PageHeader title="Reservations" subtitle={`${rows.length} bookings · ${covers} covers`}
        actions={<>
          <Button variant="secondary" onClick={() => setDate(shift(date, -1))} aria-label="Previous day">‹</Button>
          <input type="date" aria-label="Day" className="rounded-xl border px-3 py-2 text-sm" value={date} onChange={(e) => setDate(e.target.value || todayIso())} />
          <Button variant="secondary" onClick={() => setDate(shift(date, 1))} aria-label="Next day">›</Button>
          <Button onClick={() => setEditing('new')}>New reservation</Button>
        </>} />
      <Tabs tabs={[{ key: 'book', label: 'Bookings' }, { key: 'wait', label: 'Waitlist', badge: null }]} value={tab} onChange={setTab} />
      <ErrorText error={list.error || status.error} />
      {tab === 'book' && (list.isLoading ? <Spinner /> : (
        <Table rows={rows} empty="No bookings for this day." columns={[
          { key: 'time', label: 'Time', render: (r) => new Date(r.reservedFor).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
          { key: 'guest', label: 'Guest', render: (r) => <div><div className="font-medium">{r.guestName}</div><div className="text-xs text-slate-500 dark:text-slate-400">{[r.phone, r.notes].filter(Boolean).join(' · ')}</div></div> },
          { key: 'partySize', label: 'Party' },
          { key: 'table', label: 'Table', render: (r) => (['BOOKED', 'CONFIRMED'].includes(r.status) ? <Select aria-label="Table for seating" value={seatTable[r.id] ?? r.tableId ?? ''} onChange={(e) => setSeatTable({ ...seatTable, [r.id]: e.target.value })} options={[{ value: '', label: 'No table' }, ...tables.filter((t) => t.capacity >= r.partySize).map((t) => ({ value: t.id, label: `${t.name}${t.currentOrderId ? ' (busy)' : ''}` }))]} /> : tableName(r.tableId)) },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={TONE[r.status]}>{r.status.replace('_', ' ').toLowerCase()}</Badge> },
          { key: 'deposit', label: 'Deposit', render: (r) => (r.depositStatus !== 'NONE' || Number(r.depositCents) ? <button className="text-left text-xs underline" onClick={() => setDeposit(r)}>{money(r.depositCents, ent.currency)} · {r.depositStatus.toLowerCase()}</button> : <button className="text-xs text-slate-500 dark:text-slate-400 underline" onClick={() => setDeposit(r)}>add</button>) },
          { key: 'actions', label: '', render: (r) => (
            <div className="flex flex-wrap justify-end gap-1">
              {r.status === 'BOOKED' && <Button size="sm" variant="secondary" onClick={() => act(r, 'CONFIRMED')}>Confirm</Button>}
              {['BOOKED', 'CONFIRMED'].includes(r.status) && <>
                <Button size="sm" disabled={!(seatTable[r.id] || r.tableId)} onClick={() => act(r, 'SEATED')}>Seat</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => act(r, 'NO_SHOW')}>No-show</Button>
                <Button size="sm" variant="ghost" onClick={() => act(r, 'CANCELLED')}>Cancel</Button>
              </>}
              {r.status === 'SEATED' && <Button size="sm" variant="secondary" onClick={() => act(r, 'COMPLETED')}>Complete</Button>}
            </div>) },
        ]} />
      ))}
      {tab === 'wait' && (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <WaitlistPanel tables={tables} />
          <div>
            <h2 className="mb-2 font-semibold">Today</h2>
            <Table rows={history.data || []} empty="No waitlist guests today." columns={[
              { key: 'guestName', label: 'Guest' }, { key: 'partySize', label: 'Party' }, { key: 'quotedMinutes', label: 'Quoted' },
              { key: 'waited', label: 'Waited', render: (e) => (e.seatedAt ? Math.round((new Date(e.seatedAt) - new Date(e.createdAt)) / 60000) : e.waitedMinutes) },
              { key: 'status', label: 'Status', render: (e) => e.status.toLowerCase() },
            ]} />
          </div>
        </div>
      )}
      {editing && <ReservationFormModal reservation={editing === 'new' ? null : editing} date={date} settings={settings.data} tables={tables} onClose={() => setEditing(null)} />}
      {deposit && <DepositDialog reservation={deposit} currency={ent.currency} onClose={() => setDeposit(null)} />}
    </div>
  );
}
