import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, ErrorText, Input, Modal, Select } from '../../../../../shared/ui/index.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { tablesApi } from '../api/tables.api.js';
import { useFloorMutation } from '../hooks/useFloor.js';
import { TABLE_STATUS } from './tableStatus.js';

/** Actions for one table: seat guests, open the order, bill, pre-bill, transfer, merge, server, status. */
export function TableActionsModal({ table, tables, currency, onClose, onPrebill }) {
  const nav = useNavigate();
  const { can } = useAuth();
  const [guests, setGuests] = useState(String(Math.min(table.capacity, 2)));
  const [target, setTarget] = useState('');
  const [mergeIds, setMergeIds] = useState([]);
  const [serverId, setServerId] = useState('');
  const close = () => onClose();
  const seat = useFloorMutation(tablesApi.open, { onSuccess: (o) => nav(`/pos?table=${table.id}&order=${o.id}`) });
  const status = useFloorMutation(tablesApi.setStatus, { onSuccess: close });
  const transfer = useFloorMutation(tablesApi.transfer, { onSuccess: close });
  const merge = useFloorMutation(tablesApi.merge, { onSuccess: close });
  const assign = useFloorMutation(tablesApi.assignServer, { onSuccess: close });
  const servers = useQuery({ queryKey: ['users', 'servers'], queryFn: tablesApi.servers, enabled: !!table.order && can('food.floor.manage'), staleTime: 5 * 60_000 });
  const error = seat.error || status.error || transfer.error || merge.error || assign.error;
  const free = tables.filter((t) => !t.currentOrderId && t.id !== table.id && t.status !== 'CLEANING');
  const occupied = tables.filter((t) => t.currentOrderId && t.id !== table.id);
  const o = table.order;

  return (
    <Modal open title={`Table ${table.name} · ${TABLE_STATUS[table.status]?.label || table.status}`} onClose={close} wide>
      {o ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-sm">
            <div><div className="text-slate-500 dark:text-slate-400">Bill</div><div className="font-mono">{o.number}</div></div>
            <div><div className="text-slate-500 dark:text-slate-400">Total</div><div className="tabular-nums">{money(o.totalCents, currency)}</div></div>
            <div><div className="text-slate-500 dark:text-slate-400">Seated</div><div>{table.seatedMinutes ?? 0} min · {o.guests || '?'} guests</div></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => nav(`/pos?table=${table.id}&order=${o.id}`)}>Add items</Button>
            <Button variant="secondary" onClick={() => nav(`/billing?order=${o.id}`)}>Bill &amp; pay</Button>
            <Button variant="secondary" onClick={() => onPrebill(o.id)}>Print guest check</Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border p-3">
              <Select label="Move to a free table" value={target} onChange={(e) => setTarget(e.target.value)} options={[{ value: '', label: 'Choose…' }, ...free.map((t) => ({ value: t.id, label: `${t.name} (${t.capacity})` }))]} />
              <Button className="mt-2" size="sm" variant="secondary" disabled={!target} loading={transfer.isPending} onClick={() => transfer.mutate({ id: table.id, toTableId: target })}>Transfer</Button>
            </div>
            <div className="rounded-xl border p-3">
              <div className="mb-1 text-sm font-medium">Join tables (merge their bills here)</div>
              <div className="flex max-h-28 flex-wrap gap-1 overflow-auto">{occupied.map((t) => <label key={t.id} className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs"><input type="checkbox" checked={mergeIds.includes(t.id)} onChange={(e) => setMergeIds(e.target.checked ? [...mergeIds, t.id] : mergeIds.filter((x) => x !== t.id))} />{t.name}</label>)}{!occupied.length && <span className="text-xs text-slate-500 dark:text-slate-400">No other open tables.</span>}</div>
              <Button className="mt-2" size="sm" variant="secondary" disabled={!mergeIds.length} loading={merge.isPending} onClick={() => merge.mutate({ id: table.id, tableIds: mergeIds })}>Merge</Button>
            </div>
            {can('food.floor.manage') && (
              <div className="rounded-xl border p-3">
                <Select label="Server" value={serverId} onChange={(e) => setServerId(e.target.value)} options={[{ value: '', label: table.serverName ? `Current: ${table.serverName}` : 'Choose…' }, ...(servers.data || []).map((u) => ({ value: u.id, label: u.name }))]} />
                <Button className="mt-2" size="sm" variant="secondary" disabled={!serverId} loading={assign.isPending} onClick={() => assign.mutate({ id: table.id, serverId })}>Hand over</Button>
              </div>
            )}
            <div className="flex flex-wrap items-end gap-2 rounded-xl border p-3">
              {table.status !== 'BILL_REQUESTED' && <Button size="sm" variant="secondary" onClick={() => status.mutate({ id: table.id, status: 'BILL_REQUESTED' })}>Mark bill requested</Button>}
              {table.status === 'BILL_REQUESTED' && <Button size="sm" variant="secondary" onClick={() => status.mutate({ id: table.id, status: 'OCCUPIED' })}>Back to seated</Button>}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {table.status === 'CLEANING' && <Button onClick={() => status.mutate({ id: table.id, status: 'FREE' })} loading={status.isPending}>Mark clean and free</Button>}
          {table.nextReservation && <p className="rounded-xl bg-blue-50 dark:bg-blue-500/10 px-3 py-2 text-sm text-blue-800 dark:text-blue-300">Booked at {new Date(table.nextReservation.reservedFor).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} for {table.nextReservation.guestName} ({table.nextReservation.partySize}).</p>}
          <div className="flex items-end gap-2">
            <Input label="Guests" type="number" min="1" max="100" inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value)} className="w-28" />
            <Button disabled={!(Number(guests) >= 1)} loading={seat.isPending} onClick={() => seat.mutate({ id: table.id, guests: Number(guests) })}>Seat guests</Button>
            {table.status === 'FREE' && <Button variant="secondary" onClick={() => status.mutate({ id: table.id, status: 'RESERVED' })}>Hold for booking</Button>}
            {table.status === 'RESERVED' && <Button variant="secondary" onClick={() => status.mutate({ id: table.id, status: 'FREE' })}>Release hold</Button>}
          </div>
        </div>
      )}
      <div className="mt-3"><ErrorText error={error} /></div>
    </Modal>
  );
}
