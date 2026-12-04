import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { Button, Card, ErrorText, Select } from '../../../../../shared/ui/index.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { waitlistApi } from '../api/reservations.api.js';
import { useBookingMutation, useWaitlist } from '../hooks/useReservations.js';
import { waitlistFormSchema } from '../validation/reservation.schema.js';

/** Walk-in waitlist: quoted vs waited time, text "table ready", seat on a free table (opens the bill). */
export function WaitlistPanel({ tables = [] }) {
  const nav = useNavigate();
  const list = useWaitlist();
  const [adding, setAdding] = useState(false);
  const [seatFor, setSeatFor] = useState({});
  const form = useForm({ resolver: zodResolver(waitlistFormSchema), defaultValues: { guestName: '', phone: '', partySize: 2, quotedMinutes: 15, notes: '' } });
  const add = useBookingMutation(waitlistApi.add, { onSuccess: () => { form.reset(); setAdding(false); } });
  const status = useBookingMutation(waitlistApi.setStatus);
  const seat = useBookingMutation(waitlistApi.seat, { onSuccess: (r) => nav(`/pos?table=${r.order.tableId}&order=${r.order.id}`) });
  const free = tables.filter((t) => !t.currentOrderId && t.status !== 'CLEANING');
  return (
    <Card title={`Waitlist${list.data?.length ? ` (${list.data.length})` : ''}`} actions={<Button size="sm" variant="secondary" onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add guest'}</Button>}>
      {adding && (
        <form className="mb-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 dark:bg-white/[0.03] p-2" onSubmit={form.handleSubmit((v) => add.mutate({ ...v, phone: v.phone || undefined, notes: v.notes || undefined }))}>
          <Field className="col-span-2" form={form} name="guestName" label="Name" />
          <Field form={form} name="partySize" label="Party" type="number" />
          <Field form={form} name="quotedMinutes" label="Quote (min)" type="number" />
          <Field className="col-span-2" form={form} name="phone" label="Mobile (for “table ready” text)" />
          <Button type="submit" className="col-span-2" loading={add.isPending}>Add to waitlist</Button>
        </form>
      )}
      <ErrorText error={list.error || add.error || status.error || seat.error} />
      <ol className="space-y-2">
        {(list.data || []).map((e) => {
          const over = e.waitedMinutes > e.quotedMinutes;
          const fits = free.filter((t) => t.capacity >= e.partySize);
          return (
            <li key={e.id} className="rounded-xl border p-2 text-sm">
              <div className="flex justify-between"><span className="font-medium">{e.position}. {e.guestName} · {e.partySize}</span><span className={over ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}>{e.waitedMinutes}/{e.quotedMinutes} min</span></div>
              {e.status === 'NOTIFIED' && <div className="text-xs text-green-700 dark:text-green-300">Told table is ready {new Date(e.notifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>}
              <div className="mt-1 flex flex-wrap items-center gap-1">
                <Select aria-label="Table" value={seatFor[e.id] || ''} onChange={(x) => setSeatFor({ ...seatFor, [e.id]: x.target.value })} options={[{ value: '', label: fits.length ? 'Table…' : 'No free table fits' }, ...fits.map((t) => ({ value: t.id, label: `${t.name} (${t.capacity})` }))]} />
                <Button size="sm" disabled={!seatFor[e.id]} loading={seat.isPending} onClick={() => seat.mutate({ id: e.id, tableId: seatFor[e.id] })}>Seat</Button>
                {e.status === 'WAITING' && <Button size="sm" variant="secondary" onClick={() => status.mutate({ id: e.id, status: 'NOTIFIED' })}>Table ready</Button>}
                <Button size="sm" variant="ghost" onClick={() => status.mutate({ id: e.id, status: 'LEFT' })}>Left</Button>
              </div>
            </li>
          );
        })}
        {list.data && !list.data.length && <li className="text-sm text-slate-500 dark:text-slate-400">Nobody is waiting.</li>}
      </ol>
    </Card>
  );
}
