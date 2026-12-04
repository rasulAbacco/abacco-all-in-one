import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Button, Card, ErrorText, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { useProductsQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { money } from '../../../../../shared/utils/format.js';
import { WASTE_REASONS, wasteSchema } from '../validation/waste.schema.js';
import { useLogWaste, useWaste } from '../hooks/useWaste.js';

/** Waste log: record spoiled / dropped / remade items. Prepared dishes deduct their recipe ingredients. */
export function WastePage() {
  const { ent, can } = useAuth();
  const [range, setRange] = useState({ from: daysAgoIso(6), to: todayIso() });
  const list = useWaste(range);
  const products = useProductsQuery();
  const form = useForm({ resolver: zodResolver(wasteSchema), defaultValues: { productId: '', quantity: 1, reason: WASTE_REASONS[0] } });
  const log = useLogWaste({ onSuccess: () => form.reset({ productId: '', quantity: 1, reason: form.getValues('reason') }) });
  const names = new Map((products.data || []).map((p) => [p.id, p]));
  return (
    <div>
      <PageHeader title="Waste log" subtitle="Every entry takes the item out of stock at average cost and shows up in food-cost reports." />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {can('food.waste.log') && (
          <Card title="Log waste">
            <form className="grid gap-3" onSubmit={form.handleSubmit((v) => log.mutate(v))}>
              <SelectField form={form} name="productId" label="Item" options={[{ value: '', label: products.isLoading ? 'Loading…' : 'Pick an item…' }, ...(products.data || []).filter((p) => p.kind !== 'SERVICE').map((p) => ({ value: p.id, label: `${p.name}${p.unit ? ` (${p.unit})` : ''}` }))]} />
              {form.formState.errors.productId && <p className="text-xs text-red-600 dark:text-red-400">{form.formState.errors.productId.message}</p>}
              <Field form={form} name="quantity" label={`Quantity${names.get(form.watch('productId'))?.unit ? ` (${names.get(form.watch('productId')).unit})` : ''}`} type="number" step="0.001" min="0" />
              <Field form={form} name="reason" label="Reason" list="waste-reasons" />
              <datalist id="waste-reasons">{WASTE_REASONS.map((r) => <option key={r} value={r} />)}</datalist>
              <Button type="submit" loading={log.isPending}>Log waste</Button>
              {log.isSuccess && <p className="text-xs text-emerald-700 dark:text-emerald-300">Logged · cost {money(log.data.costCents, ent.currency)}</p>}
              <ErrorText error={log.error} />
            </form>
          </Card>
        )}
        <Card>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><DateRangeBar value={range} onChange={setRange} /><Stat label="Waste cost" value={money(list.data?.totalCostCents || 0, ent.currency)} /></div>
          {list.isLoading ? <Spinner /> : <Table rows={list.data?.rows || []} columns={[
            { key: 'createdAt', label: 'When', render: (r) => new Date(r.createdAt).toLocaleString() },
            { key: 'productName', label: 'Item' },
            { key: 'quantity', label: 'Qty', align: 'right', render: (r) => Number(r.quantity) },
            { key: 'reason', label: 'Reason' },
            { key: 'costCents', label: 'Cost', align: 'right', render: (r) => money(r.costCents, ent.currency) },
          ]} empty="No waste logged in this period." />}
          <ErrorText error={list.error} />
        </Card>
      </div>
    </div>
  );
}
