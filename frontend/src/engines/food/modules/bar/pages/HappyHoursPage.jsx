import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, Modal, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { useCategoriesQuery, useProductsQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { money } from '../../../../../shared/utils/format.js';
import { barApi } from '../api/bar.api.js';
import { useBarMutation, useHappyHours, useHappyReport } from '../hooks/useBar.js';
import { DAY_NAMES } from '../utils/bar.rules.js';
import { happyHourSchema, toHappyHourBody } from '../validation/bar.schema.js';

const KINDS = [{ value: 'PERCENT', label: '% off' }, { value: 'AMOUNT_OFF', label: 'Amount off each' }, { value: 'FIXED', label: 'Fixed price each' }];
const BLANK = { name: '', days: [1, 2, 3, 4, 5], startTime: '16:00', endTime: '19:00', kind: 'PERCENT', value: 25, categoryIds: [], productIds: [], isActive: true };

/**
 * Happy hours (Pub & bar): days, start and end time (overnight allowed) in the business time zone, and the deal
 * on the chosen categories or drinks. The till shows a strip while one is on; the price is set on each drink when
 * it is ordered, so rounds already on a tab keep their price after happy hour ends.
 */
export function HappyHoursPage() {
  const { ent, can } = useAuth();
  const list = useHappyHours();
  const [editing, setEditing] = useState(null); // null | 'new' | rule
  const [range, setRange] = useState({ from: daysAgoIso(6), to: todayIso() });
  const report = useHappyReport(range);
  const toggle = useBarMutation((r) => barApi.updateHappyHour({ id: r.id, isActive: !r.isActive }));
  const remove = useBarMutation((id) => barApi.removeHappyHour(id));
  const manage = can('food.happyhour.manage');
  const m = (c) => money(c || 0, ent.currency);
  return (
    <div>
      <PageHeader title="Happy hours" subtitle="Time-based drink prices, in the business time zone. A drink keeps the price it was ordered at, even after happy hour ends." actions={manage && <Button onClick={() => setEditing('new')}>New happy hour</Button>} />
      <div className="grid gap-4">
        <Card>
          {list.isLoading ? <Spinner /> : <Table rows={list.data || []} columns={[
            { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}{r.live && <span className="ml-2"><Badge tone="amber">On now</Badge></span>}</span> },
            { key: 'label', label: 'Deal & hours' },
            { key: 'targets', label: 'For', render: (r) => `${r.categoryIds.length} categor${r.categoryIds.length === 1 ? 'y' : 'ies'}, ${r.productIds.length} item${r.productIds.length === 1 ? '' : 's'}` },
            { key: 'isActive', label: 'Status', render: (r) => (r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Off</Badge>) },
            ...(manage ? [{ key: 'actions', label: '', align: 'right', render: (r) => (
              <span className="inline-flex gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>Edit</Button>
                <Button size="sm" variant="secondary" loading={toggle.isPending && toggle.variables?.id === r.id} onClick={() => toggle.mutate(r)}>{r.isActive ? 'Switch off' : 'Switch on'}</Button>
                <Button size="sm" variant="danger" loading={remove.isPending && remove.variables === r.id} onClick={() => remove.mutate(r.id)}>Delete</Button>
              </span>
            ) }] : []),
          ]} empty="No happy hours yet." />}
          <ErrorText error={list.error || toggle.error || remove.error} />
        </Card>
        <Card title="Happy-hour sales">
          <div className="mb-3"><DateRangeBar value={range} onChange={setRange} /></div>
          {report.isLoading && <Spinner />}
          {report.data && (
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat label="Drinks at happy-hour price" value={report.data.items} />
                <Stat label="Happy-hour sales" value={m(report.data.salesCents)} />
                <Stat label="Discount given" value={m(report.data.discountCents)} />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <Table rowKey="name" rows={report.data.byRule} columns={[{ key: 'name', label: 'Happy hour' }, { key: 'items', label: 'Drinks', align: 'right' }, { key: 'salesCents', label: 'Sales', align: 'right', render: (r) => m(r.salesCents) }, { key: 'discountCents', label: 'Discount', align: 'right', render: (r) => m(r.discountCents) }]} empty="No happy-hour sales." />
                <Table rowKey="name" rows={report.data.byItem} columns={[{ key: 'name', label: 'Drink' }, { key: 'items', label: 'Sold', align: 'right' }, { key: 'salesCents', label: 'Sales', align: 'right', render: (r) => m(r.salesCents) }]} empty="No happy-hour sales." />
              </div>
            </div>
          )}
          <ErrorText error={report.error} />
        </Card>
      </div>
      {editing && <HappyHourModal rule={editing === 'new' ? null : editing} currency={ent.currency} onClose={() => setEditing(null)} />}
    </div>
  );
}

function HappyHourModal({ rule, currency, onClose }) {
  const categories = useCategoriesQuery();
  const products = useProductsQuery({ kind: 'MENU_ITEM' });
  const init = rule ? { ...rule, value: rule.kind === 'PERCENT' ? rule.value : rule.value / 100 } : BLANK;
  const form = useForm({ resolver: zodResolver(happyHourSchema), defaultValues: init });
  const save = useBarMutation((v) => (rule ? barApi.updateHappyHour({ id: rule.id, ...toHappyHourBody(v) }) : barApi.createHappyHour(toHappyHourBody(v))), { onSuccess: onClose });
  const days = form.watch('days') || [];
  const cats = form.watch('categoryIds') || [];
  const items = form.watch('productIds') || [];
  const kind = form.watch('kind');
  const flip = (name, list, id) => form.setValue(name, list.includes(id) ? list.filter((x) => x !== id) : [...list, id], { shouldValidate: true });
  const err = form.formState.errors;
  return (
    <Modal open wide title={rule ? `Edit ${rule.name}` : 'New happy hour'} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>}>
      <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
        <Field form={form} name="name" label="Name" placeholder="Weekday happy hour" />
        <fieldset>
          <legend className="mb-1 text-sm text-slate-600 dark:text-slate-300">Days</legend>
          <div className="flex flex-wrap gap-1.5">
            {DAY_NAMES.map((d, i) => <button key={d} type="button" aria-pressed={days.includes(i)} onClick={() => flip('days', days, i)} className={`rounded-lg border px-2.5 py-1 text-sm ${days.includes(i) ? 'border-[var(--brand)] bg-[var(--brand)] text-white' : 'border-slate-200 dark:border-white/10'}`}>{d}</button>)}
          </div>
          {err.days && <p className="mt-1 text-xs text-red-600">{err.days.message}</p>}
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field form={form} name="startTime" label="Starts" type="time" />
          <Field form={form} name="endTime" label="Ends" type="time" hint="Earlier than the start = runs past midnight" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <SelectField form={form} name="kind" label="Deal" options={KINDS} />
          <Field form={form} name="value" label={kind === 'PERCENT' ? '% off' : `Amount (${currency})`} type="number" step="0.01" min="0" />
        </div>
        <fieldset>
          <legend className="mb-1 text-sm text-slate-600 dark:text-slate-300">Categories</legend>
          <div className="flex max-h-28 flex-wrap gap-1.5 overflow-auto">
            {(categories.data || []).map((c) => <button key={c.id} type="button" aria-pressed={cats.includes(c.id)} onClick={() => flip('categoryIds', cats, c.id)} className={`rounded-lg border px-2.5 py-1 text-sm ${cats.includes(c.id) ? 'border-[var(--brand)] bg-[var(--brand)]/15 font-semibold' : 'border-slate-200 dark:border-white/10'}`}>{c.name}</button>)}
          </div>
          {err.categoryIds && <p className="mt-1 text-xs text-red-600">{err.categoryIds.message}</p>}
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm text-slate-600 dark:text-slate-300">Or single drinks</legend>
          <div className="flex max-h-36 flex-wrap gap-1.5 overflow-auto">
            {(products.data || []).map((p) => <button key={p.id} type="button" aria-pressed={items.includes(p.id)} onClick={() => flip('productIds', items, p.id)} className={`rounded-lg border px-2.5 py-1 text-sm ${items.includes(p.id) ? 'border-[var(--brand)] bg-[var(--brand)]/15 font-semibold' : 'border-slate-200 dark:border-white/10'}`}>{p.name}</button>)}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...form.register('isActive')} /> Active</label>
        <ErrorText error={save.error} />
      </form>
    </Modal>
  );
}
