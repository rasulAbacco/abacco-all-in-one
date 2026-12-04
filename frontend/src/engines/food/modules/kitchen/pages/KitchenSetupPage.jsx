import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Badge, Button, Card, ErrorText, PageHeader, Select, Spinner, Table } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { useCategoriesQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { kitchenApi } from '../api/kitchen.api.js';
import { useKitchenMutation, useStationRoutes, useStations } from '../hooks/useKitchen.js';
import { STATION_KINDS, stationFormSchema } from '../validation/station.schema.js';

/** Kitchen setup: stations (target times, printers) and routing rules (which category goes to which station). */
export function KitchenSetupPage() {
  const stations = useStations();
  const routes = useStationRoutes();
  const cats = useCategoriesQuery();
  const create = useKitchenMutation(kitchenApi.createStation);
  const update = useKitchenMutation(kitchenApi.updateStation);
  const saveRoutes = useKitchenMutation(kitchenApi.saveRoutes);
  const [map, setMap] = useState({});
  useEffect(() => { if (routes.data) setMap(Object.fromEntries(routes.data.map((r) => [r.categoryId, r.stationId]))); }, [routes.data]);
  const form = useForm({ resolver: zodResolver(stationFormSchema), defaultValues: { name: '', kind: 'kitchen', targetMinutes: 15, printerKey: '' } });
  if (stations.isLoading || cats.isLoading) return <Spinner />;
  const routable = (stations.data || []).filter((s) => s.isActive && s.kind !== 'expo');
  return (
    <div>
      <PageHeader title="Kitchen setup" subtitle="Stations, target times, printers and where each menu category is sent." />
      <ErrorText error={stations.error || create.error || update.error || saveRoutes.error} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Stations">
          <Table rows={stations.data || []} columns={[
            { key: 'name', label: 'Station', render: (s) => <span className={s.isActive ? '' : 'text-slate-400 line-through'}>{s.name}</span> },
            { key: 'kind', label: 'Type', render: (s) => <Badge tone={s.kind === 'expo' ? 'violet' : 'slate'}>{s.kind}</Badge> },
            { key: 'targetMinutes', label: 'Target', render: (s) => <input aria-label={`Target minutes for ${s.name}`} type="number" min="1" max="240" defaultValue={s.targetMinutes} className="w-16 rounded border px-1" onBlur={(e) => Number(e.target.value) !== s.targetMinutes && update.mutate({ id: s.id, targetMinutes: Number(e.target.value) })} /> },
            { key: 'printerKey', label: 'Printer', render: (s) => s.printerKey || '—' },
            { key: 'a', label: '', render: (s) => <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: s.id, isActive: !s.isActive })}>{s.isActive ? 'Turn off' : 'Turn on'}</Button> },
          ]} />
          <form className="mt-4 grid grid-cols-2 gap-2 border-t pt-3" onSubmit={form.handleSubmit((v) => create.mutate({ ...v, printerKey: v.printerKey || null }, { onSuccess: () => form.reset() }))}>
            <Field form={form} name="name" label="New station" />
            <SelectField form={form} name="kind" label="Type" options={STATION_KINDS.map((k) => ({ value: k, label: k }))} />
            <Field form={form} name="targetMinutes" label="Target minutes" type="number" />
            <Field form={form} name="printerKey" label="Printer key" hint="receipt, kitchen, bar … (Bridge)" />
            <Button type="submit" className="col-span-2" loading={create.isPending}>Add station</Button>
          </form>
        </Card>
        <Card title="Routing rules" actions={<Button size="sm" loading={saveRoutes.isPending} onClick={() => saveRoutes.mutate(Object.entries(map).filter(([, s]) => s).map(([categoryId, stationId]) => ({ categoryId, stationId })))}>Save routing</Button>}>
          <p className="mb-2 text-sm text-slate-500 dark:text-slate-400">An item's own station (set on the menu item) wins. Otherwise its category decides. Unrouted items go to the first station.</p>
          <ul className="divide-y">
            {(cats.data || []).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>{c.name}</span>
                <Select aria-label={`Station for ${c.name}`} value={map[c.id] || ''} onChange={(e) => setMap({ ...map, [c.id]: e.target.value })} options={[{ value: '', label: 'Default' }, ...routable.map((s) => ({ value: s.id, label: s.name }))]} />
              </li>
            ))}
          </ul>
          {saveRoutes.isSuccess && <p role="status" className="mt-2 text-sm text-green-700 dark:text-green-300">Routing saved.</p>}
        </Card>
      </div>
    </div>
  );
}
