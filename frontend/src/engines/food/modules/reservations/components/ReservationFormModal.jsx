import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { reservationsApi } from '../api/reservations.api.js';
import { useBookingMutation, useSuggestedTables } from '../hooks/useReservations.js';
import { reservationFormSchema, toReservationBody } from '../validation/reservation.schema.js';

const pad = (n) => String(n).padStart(2, '0');
const localParts = (d) => ({ date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` });

/** Create or edit a booking. Suggests free tables that fit the party for the chosen time. */
export function ReservationFormModal({ reservation, date, settings, tables, onClose }) {
  const start = reservation ? new Date(reservation.reservedFor) : new Date(`${date}T19:00:00`);
  const form = useForm({
    resolver: zodResolver(reservationFormSchema),
    defaultValues: {
      guestName: reservation?.guestName || '', phone: reservation?.phone || '', email: reservation?.email || '', partySize: reservation?.partySize || 2,
      ...localParts(start), durationMin: reservation?.durationMin || settings?.reservation?.defaultDurationMin || 90, tableId: reservation?.tableId || '',
      deposit: reservation ? Number(reservation.depositCents) / 100 : 0, source: reservation?.source || 'phone', notes: reservation?.notes || '',
    },
  });
  const [d, t, party, dur] = useWatch({ control: form.control, name: ['date', 'time', 'partySize', 'durationMin'] });
  const when = d && /^\d{2}:\d{2}$/.test(t || '') ? new Date(`${d}T${t}:00`) : null;
  const suggest = useSuggestedTables(when ? { reservedFor: when.toISOString(), partySize: Number(party) || 1, durationMin: Number(dur) || 90, excludeId: reservation?.id } : null);
  const save = useBookingMutation((body) => (reservation ? reservationsApi.update({ id: reservation.id, ...body }) : reservationsApi.create(body)), { onSuccess: onClose });
  const perGuest = settings?.reservation?.depositPerGuestCents || 0;
  const large = Number(party) >= (settings?.reservation?.largePartySize || 999);
  const suggested = new Set((suggest.data || []).map((x) => x.id));
  const tableOptions = [{ value: '', label: 'No table yet' }, ...tables.filter((x) => x.capacity >= (Number(party) || 1)).map((x) => ({ value: x.id, label: `${x.name} (${x.capacity})${suggested.has(x.id) ? ' · free' : suggest.data ? ' · booked' : ''}` }))];
  return (
    <Modal open wide title={reservation ? `Edit booking · ${reservation.guestName}` : 'New reservation'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(toReservationBody(v)))}>{reservation ? 'Save changes' : 'Book'}</Button></>}>
      <form className="grid gap-3 md:grid-cols-3" onSubmit={(e) => e.preventDefault()}>
        <Field className="md:col-span-2" form={form} name="guestName" label="Guest name" />
        <Field form={form} name="partySize" label="Party size" type="number" />
        <Field form={form} name="date" label="Date" type="date" />
        <Field form={form} name="time" label="Time" type="time" step="900" />
        <Field form={form} name="durationMin" label="Length (min)" type="number" step="15" />
        <Field form={form} name="phone" label="Phone" />
        <Field form={form} name="email" label="Email" type="email" />
        <SelectField form={form} name="source" label="Source" options={[{ value: 'phone', label: 'Phone' }, { value: 'walk_in', label: 'Walk-in' }, { value: 'online', label: 'Online' }, { value: 'app', label: 'App' }]} />
        <SelectField className="md:col-span-2" form={form} name="tableId" label="Table" options={tableOptions} />
        <Field form={form} name="deposit" label="Deposit" type="number" step="0.01" hint={large && perGuest ? `Suggested ${((perGuest * Number(party)) / 100).toFixed(2)} for ${party} guests` : undefined} />
        <Field className="md:col-span-3" form={form} name="notes" label="Notes (allergies, occasion, seating)" />
      </form>
      {suggest.data && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{suggest.data.length} table(s) free for this time and party size.</p>}
      <div className="mt-2"><ErrorText error={save.error} /></div>
    </Modal>
  );
}
