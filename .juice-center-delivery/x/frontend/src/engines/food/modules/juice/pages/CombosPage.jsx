import { useMemo, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, Modal, PageHeader, Spinner } from '../../../../../shared/ui/index.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { useProductsQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { money } from '../../../../../shared/utils/format.js';
import { juiceApi } from '../api/juice.api.js';
import { useCombos, useJuiceMutation } from '../hooks/useJuice.js';
import { MAX_COMBO_PICKS, slotGroupNames } from '../utils/juice.rules.js';
import { comboSchema, fromCombo, toComboBody } from '../validation/juice.schema.js';

const blankSlot = () => ({ label: '', count: 1, optional: false, options: [{ key: '', upcharge: '0' }] });

/**
 * Combo deals (Juice center): a deal price with choices, e.g. "Two Large Juices" (pick any two) or "Smoothie +
 * Snack". On the till a combo opens like any item with options; the receipt and juice screen list the picks, and
 * each pick's recipe comes off stock. A premium pick can carry an upcharge.
 */
export function CombosPage() {
  const { ent, can } = useAuth();
  const combos = useCombos();
  const [edit, setEdit] = useState(null); // 'new' | combo
  const m = (c) => money(c || 0, ent.currency);
  const toggle = useJuiceMutation((c) => juiceApi.updateCombo({ id: c.id, isActive: !c.isActive }));
  return (
    <div>
      <PageHeader title="Combo deals" subtitle="Deal prices with choices. Sold from the counter like any item; every pick comes off stock through its own recipe."
        actions={can('food.combo.manage') && <Button onClick={() => setEdit('new')}>New combo</Button>} />
      {combos.isLoading && <Spinner />}
      <ErrorText error={combos.error || toggle.error} />
      <div className="grid gap-4 md:grid-cols-2">
        {(combos.data || []).map((c) => (
          <Card key={c.id} title={c.name} actions={(
            <>
              {!c.isActive && <Badge>Off</Badge>}
              {can('food.combo.manage') && <Button size="sm" variant="secondary" onClick={() => toggle.mutate(c)}>{c.isActive ? 'Turn off' : 'Turn on'}</Button>}
              {can('food.combo.manage') && <Button size="sm" onClick={() => setEdit(c)}>Edit</Button>}
            </>
          )}>
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-semibold tabular-nums">{m(c.priceCents)}</span>
              <span className="text-sm text-slate-500 dark:text-slate-400">bought separately {c.regularLowCents === c.regularHighCents ? m(c.regularLowCents) : `${m(c.regularLowCents)}–${m(c.regularHighCents)}`}</span>
              {c.savingFromCents > 0 && <Badge tone="green">Saves from {m(c.savingFromCents)}</Badge>}
            </div>
            {c.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{c.description}</p>}
            <ul className="mt-3 grid gap-2 text-sm">
              {c.slots.map((s) => (
                <li key={s.label}>
                  <span className="font-medium">{slotGroupNames(s).join(', ')}</span>{s.optional ? ' (optional)' : ''}:{' '}
                  <span className="text-slate-600 dark:text-slate-300">{s.options.map((o) => `${o.name}${o.upchargeCents ? ` +${m(o.upchargeCents)}` : ''}`).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      {combos.data && !combos.data.length && <Card><p className="text-sm text-slate-600 dark:text-slate-300">No combos yet. Make one with <strong>New combo</strong>: a name, the deal price and what the customer picks.</p></Card>}
      {edit && <ComboModal combo={edit === 'new' ? null : edit} currency={ent.currency} onClose={() => setEdit(null)} />}
    </div>
  );
}

/** Items that can go in a combo, one entry per size: "Fresh Orange (Large)". */
function useComboChoices() {
  const products = useProductsQuery();
  return useMemo(() => (products.data || [])
    .filter((p) => ['MENU_ITEM', 'GOODS'].includes(p.kind) && p.isActive !== false)
    .flatMap((p) => (p.variants?.length ? p.variants.map((v) => ({ value: `${p.id}|${v.id}`, label: `${p.name} (${v.name})`, priceCents: v.priceCents })) : [{ value: `${p.id}|`, label: p.name, priceCents: p.priceCents }]))
    .sort((a, b) => a.label.localeCompare(b.label)), [products.data]);
}

function SlotEditor({ form, index, choices, currency, onRemove }) {
  const opts = useFieldArray({ control: form.control, name: `slots.${index}.options` });
  return (
    <fieldset className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
      <legend className="px-1 text-sm font-medium">Choice {index + 1}</legend>
      <div className="grid items-end gap-2 sm:grid-cols-[1fr_110px_auto_auto]">
        <Field form={form} name={`slots.${index}.label`} label="Name" placeholder="Juice" />
        <Field form={form} name={`slots.${index}.count`} label="Picks" type="number" min="1" max={MAX_COMBO_PICKS} />
        <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" {...form.register(`slots.${index}.optional`)} /> Optional</label>
        <Button variant="ghost" aria-label={`Remove choice ${index + 1}`} onClick={onRemove}>✕</Button>
      </div>
      <div className="mt-2 grid gap-2">
        {opts.fields.map((f, i) => (
          <div key={f.id} className="grid items-end gap-2 sm:grid-cols-[1fr_120px_auto]">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{i === 0 ? 'Items to pick from' : <span className="sr-only">Item {i + 1}</span>}</span>
              <select aria-label={`Choice ${index + 1} item ${i + 1}`} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2 dark:border-white/10 dark:bg-white/5" {...form.register(`slots.${index}.options.${i}.key`)}>
                <option value="">Pick an item and size…</option>
                {choices.map((c) => <option key={c.value} value={c.value}>{c.label} · {money(c.priceCents, currency)}</option>)}
              </select>
            </label>
            <Field form={form} name={`slots.${index}.options.${i}.upcharge`} label={i === 0 ? `Upcharge (${currency})` : ''} type="number" step="0.01" min="0" />
            <Button variant="ghost" aria-label={`Remove item ${i + 1}`} disabled={opts.fields.length === 1} onClick={() => opts.remove(i)}>✕</Button>
          </div>
        ))}
        <Button size="sm" variant="secondary" className="justify-self-start" onClick={() => opts.append({ key: '', upcharge: '0' })}>Add an item</Button>
      </div>
    </fieldset>
  );
}

function ComboModal({ combo, currency, onClose }) {
  const choices = useComboChoices();
  const form = useForm({ resolver: zodResolver(comboSchema), defaultValues: combo ? fromCombo(combo) : { name: '', description: '', price: '', slots: [blankSlot()] } });
  const slots = useFieldArray({ control: form.control, name: 'slots' });
  const save = useJuiceMutation((v) => (combo ? juiceApi.updateCombo({ id: combo.id, ...toComboBody(v) }) : juiceApi.createCombo(toComboBody(v))), { onSuccess: onClose });
  const slotsError = form.formState.errors.slots?.message || form.formState.errors.slots?.root?.message;
  return (
    <Modal open wide title={combo ? `Edit ${combo.name}` : 'New combo'} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save combo</Button></>}>
      <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
        <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
          <Field form={form} name="name" label="Combo name" placeholder="Two Large Juices" />
          <Field form={form} name="price" label={`Deal price (${currency})`} type="number" step="0.01" min="0" />
        </div>
        <Field form={form} name="description" label="Description (optional)" placeholder="Pick any two large juices." />
        {slots.fields.map((f, i) => <SlotEditor key={f.id} form={form} index={i} choices={choices} currency={currency} onRemove={() => slots.remove(i)} />)}
        <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => slots.append(blankSlot())}>Add a choice</Button>
        {slotsError && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{slotsError}</p>}
        <p className="text-xs text-slate-500 dark:text-slate-400">Items that come in sizes are listed once per size: the combo includes that size and its recipe comes off stock. Changing the choices of a combo applies to new sales only.</p>
        <ErrorText error={save.error} />
      </form>
    </Modal>
  );
}
