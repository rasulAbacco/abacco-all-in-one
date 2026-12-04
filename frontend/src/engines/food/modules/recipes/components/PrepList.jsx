import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Badge, Button, Card, ErrorText, Table } from '../../../../../shared/ui/index.jsx';
import { prepSchema } from '../validation/recipe.schema.js';
import { usePrepList } from '../hooks/useRecipes.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';

const qty = (n, unit) => `${Math.round(Number(n) * 1000) / 1000}${unit ? ` ${unit}` : ''}`;

/** Planned portions → prep items to make and raw ingredients needed vs. stock on hand. */
export function PrepList({ items }) {
  const run = usePrepList();
  const form = useForm({ resolver: zodResolver(prepSchema), defaultValues: { items: [{ productId: items[0]?.productId || '', quantity: 10 }] } });
  const rows = useFieldArray({ control: form.control, name: 'items' });
  const r = run.data;
  return (
    <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
      <Card title="Planned portions">
        <form className="grid gap-2" onSubmit={form.handleSubmit((v) => run.mutate(v.items))}>
          {rows.fields.map((f, i) => (
            <div key={f.id} className="flex gap-2">
              <select aria-label="Item" className="flex-1 rounded-lg border px-2 py-1.5 text-sm" {...form.register(`items.${i}.productId`)}>{items.map((it) => <option key={it.productId} value={it.productId}>{it.productName}</option>)}</select>
              <input aria-label="Portions" type="number" min="1" className="w-20 rounded-lg border px-2 py-1.5 text-sm" {...form.register(`items.${i}.quantity`)} />
              <button type="button" aria-label="Remove" className="grid h-7 w-7 place-items-center rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={() => rows.remove(i)}><Icon name="x" className="h-4 w-4" /></button>
            </div>
          ))}
          {form.formState.errors.items?.message && <p className="text-xs text-red-600 dark:text-red-400">{form.formState.errors.items.message}</p>}
          <div className="flex gap-2"><Button variant="secondary" onClick={() => rows.append({ productId: items[0]?.productId || '', quantity: 10 })}>Add item</Button><Button type="submit" loading={run.isPending}>Build prep list</Button></div>
          <ErrorText error={run.error} />
        </form>
      </Card>
      <div className="grid gap-4">
        {r && <Card title="Prep to make"><Table rows={r.prepItems} columns={[{ key: 'name', label: 'Prep item' }, { key: 'required', label: 'Needed', align: 'right', render: (x) => qty(x.required, x.unit) }, { key: 'onHand', label: 'On hand', align: 'right', render: (x) => qty(x.onHand, x.unit) }, { key: 'shortfall', label: 'To make', align: 'right', render: (x) => (x.shortfall > 0 ? <Badge tone="amber">{qty(x.shortfall, x.unit)}</Badge> : '—') }]} empty="No sub-recipes involved." /></Card>}
        {r && <Card title="Ingredients"><Table rows={r.ingredients} columns={[{ key: 'name', label: 'Ingredient' }, { key: 'required', label: 'Needed', align: 'right', render: (x) => qty(x.required, x.unit) }, { key: 'onHand', label: 'On hand', align: 'right', render: (x) => qty(x.onHand, x.unit) }, { key: 'shortfall', label: 'Short', align: 'right', render: (x) => (x.shortfall > 0 ? <Badge tone="red">{qty(x.shortfall, x.unit)}</Badge> : <Badge tone="green">ok</Badge>) }]} /></Card>}
      </div>
    </div>
  );
}
