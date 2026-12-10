import { useEffect } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Card, ErrorText, PageHeader, Spinner } from '../../../../../shared/ui/index.jsx';
import { CheckboxField, Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { useFoodSettings, useUpdateFoodSettings } from '../hooks/useFoodSettings.js';
import { fromForm, settingsFormSchema, toForm } from '../validation/settings.schema.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';

/** Restaurant settings: table cleaning, courses, auto-gratuity, KDS alerts, dayparts, tip pool and reservations. */
export function RestaurantSettingsPage() {
  const { ent } = useAuth();
  const cs = ent?.typeConfig?.counterService;
  // Counter service card: only the parts this platform uses (stamp card, tip prompt, cup labels).
  const counter = !!(cs && (cs.stamps || cs.tipPrompt || cs.cupLabels));
  const pickup = !!(ent?.typeConfig?.pickupScreen || ent?.typeConfig?.counterService?.pickupBoard);
  const settings = useFoodSettings();
  const save = useUpdateFoodSettings();
  const form = useForm({ resolver: zodResolver(settingsFormSchema) });
  const parts = useFieldArray({ control: form.control, name: 'dayparts' });
  useEffect(() => { if (settings.data) form.reset(toForm(settings.data)); }, [settings.data, form]);
  if (settings.isLoading || !form.getValues('dayparts')) return <Spinner />;
  return (
    <form onSubmit={form.handleSubmit((v) => save.mutate(fromForm(v)))}>
      <PageHeader title={ent?.labels?.foodSettings || 'Restaurant settings'} subtitle={cs?.stamps ? 'Counter service, stamp card, tips, the barista screen and reports.' : cs ? 'Counter service, the pickup screen, the kitchen display and reports.' : 'How the floor, kitchen, tips and bookings work for this restaurant.'} actions={<Button type="submit" loading={save.isPending}>Save settings</Button>} />
      {save.isSuccess && <p role="status" className="mb-3 rounded-xl bg-green-50 dark:bg-green-500/10 px-3 py-2 text-sm text-green-800 dark:text-green-300">Settings saved.</p>}
      <ErrorText error={save.error || settings.error} />
      <div className="grid gap-4 lg:grid-cols-2">
        {counter && (
          <Card title="Counter service">
            <div className="grid grid-cols-2 gap-3">
              {ent.typeConfig.counterService.stamps && <div className="col-span-2"><CheckboxField form={form} name="counter.stampsEnabled" label="Stamp card: one stamp per drink, then a free drink" /></div>}
              {ent.typeConfig.counterService.stamps && <Field form={form} name="counter.stampsRequired" label="Stamps for a free drink" type="number" />}
              {cs.tipPrompt && <Field form={form} name="counter.tipPercentsText" label="Tip choices %" hint="Up to 4, e.g. 10, 15, 20. Empty = no tip prompt." />}
              {cs.cupLabels && <div className="col-span-2"><CheckboxField form={form} name="counter.autoPrintLabels" label="Print cup labels after every sale" /></div>}
            </div>
          </Card>
        )}
        {pickup && (
          <Card title="Pickup screen">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><CheckboxField form={form} name="pickup.chime" label="Chime when an order number turns ready" /></div>
              <div className="col-span-2"><CheckboxField form={form} name="pickup.announce" label="Speak the order number (voice call-out)" /></div>
              <div className="col-span-2"><CheckboxField form={form} name="pickup.showNames" label="Show first names next to numbers" /></div>
              <Field form={form} name="pickup.clearReadyAfterMinutes" label="Ready numbers stay up (min)" type="number" hint="0 = until collected." />
              <Field form={form} name="pickup.headline" label="Headline on the screen" placeholder="Order status" />
              <Field className="col-span-2" form={form} name="pickup.voiceTemplate" label="Words spoken" hint="{number} = order number, {name} = “, Sam” when names are on." />
            </div>
          </Card>
        )}
        <Card title="Floor & ordering">
          <div className="space-y-3">
            <CheckboxField form={form} name="tableCleaning" label="Tables go to “cleaning” after the bill is paid" />
            <CheckboxField form={form} name="coursesEnabled" label="Use courses (hold and fire)" />
          </div>
        </Card>
        <Card title="Auto-gratuity for large parties">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><CheckboxField form={form} name="autoGratuity.enabled" label="Add a service charge automatically" /></div>
            <Field form={form} name="autoGratuity.minGuests" label="From party size" type="number" />
            <Field form={form} name="autoGratuity.ratePercent" label="Rate %" type="number" step="0.5" />
          </div>
        </Card>
        <Card title="Kitchen display">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><CheckboxField form={form} name="kds.soundAlerts" label="Sound when a new ticket arrives" /></div>
            <div className="col-span-2"><CheckboxField form={form} name="kds.bumpToServed" label="Bumping a ready ticket marks it served (no expo)" /></div>
            <Field form={form} name="kds.warnPercent" label="Turn amber at % of target time" type="number" />
          </div>
        </Card>
        <Card title="Tip pool">
          <div className="grid grid-cols-2 gap-3">
            <Field form={form} name="tipPool.poolPercent" label="Share of tips pooled %" type="number" />
            <SelectField form={form} name="tipPool.basis" label="Split by" options={[{ value: 'hours', label: 'Hours worked' }, { value: 'equal', label: 'Equal shares' }]} />
            <Field className="col-span-2" form={form} name="tipPool.positionsText" label="Positions in the pool" hint="Comma separated, e.g. Server, Busser, Bartender. Empty = everyone who worked." />
          </div>
        </Card>
        <Card title="Reservations">
          <div className="grid grid-cols-3 gap-3">
            <Field form={form} name="reservation.defaultDurationMin" label="Default length (min)" type="number" />
            <Field form={form} name="reservation.depositPerGuest" label="Deposit per guest" type="number" step="0.01" />
            <Field form={form} name="reservation.largePartySize" label="Deposit from party size" type="number" />
          </div>
        </Card>
        <Card title="Dayparts (reports)" actions={<Button type="button" size="sm" variant="secondary" disabled={parts.fields.length >= 8} onClick={() => parts.append({ key: `part${parts.fields.length + 1}`, label: 'New', startHour: 0, endHour: 1 })}>Add</Button>}>
          <div className="space-y-2">
            {parts.fields.map((f, i) => (
              <div key={f.id} className="grid grid-cols-[1fr_1fr_80px_80px_auto] items-end gap-2">
                <Field form={form} name={`dayparts.${i}.label`} label={i === 0 ? 'Name' : undefined} />
                <Field form={form} name={`dayparts.${i}.key`} label={i === 0 ? 'Key' : undefined} />
                <Field form={form} name={`dayparts.${i}.startHour`} label={i === 0 ? 'From h' : undefined} type="number" />
                <Field form={form} name={`dayparts.${i}.endHour`} label={i === 0 ? 'To h' : undefined} type="number" />
                <Button type="button" variant="ghost" aria-label="Remove daypart" disabled={parts.fields.length <= 1} onClick={() => parts.remove(i)}><Icon name="x" className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </form>
  );
}
