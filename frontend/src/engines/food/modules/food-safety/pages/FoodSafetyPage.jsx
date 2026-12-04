import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Badge, Button, Card, ErrorText, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { CHECK_KINDS, TEMP_KINDS, inRange, safetySchema } from '../validation/foodSafety.schema.js';
import { useLogCheck, useSafetyLog } from '../hooks/useFoodSafety.js';

const kindLabel = Object.fromEntries(CHECK_KINDS.map((k) => [k.value, k.label]));

/** HACCP-style log: temperatures and checks with safe ranges; failures need a corrective action and notify managers. */
export function FoodSafetyPage() {
  const [range, setRange] = useState({ from: daysAgoIso(6), to: todayIso() });
  const list = useSafetyLog(range);
  const ranges = list.data?.ranges;
  const form = useForm({ resolver: zodResolver(safetySchema), defaultValues: { kind: 'fridge', subject: '', reading: '', result: 'auto', correctiveAction: '' } });
  const log = useLogCheck({ onSuccess: () => form.reset({ ...form.getValues(), subject: '', reading: '', correctiveAction: '', result: 'auto' }) });
  const [kind, reading, result] = form.watch(['kind', 'reading', 'result']);
  const isTemp = TEMP_KINDS.includes(kind);
  const failing = result === 'fail' || (result === 'auto' && !inRange(ranges, kind, reading));
  const submit = form.handleSubmit((v) => {
    if (failing && !v.correctiveAction) { form.setError('correctiveAction', { message: 'Out of range: record what was done about it.' }); return; }
    log.mutate({ kind: v.kind, subject: v.subject, reading: v.reading === '' ? undefined : v.reading, unit: isTemp ? 'F' : undefined, passed: v.result === 'auto' ? undefined : v.result === 'pass', correctiveAction: v.correctiveAction || undefined });
  });
  return (
    <div>
      <PageHeader title="Food safety" subtitle="Temperature and hygiene checks. Out-of-range readings are flagged and managers are notified." />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Card title="Record a check">
          <form className="grid gap-3" onSubmit={submit}>
            <SelectField form={form} name="kind" label="Check" options={CHECK_KINDS} />
            <Field form={form} name="subject" label="What" placeholder="Walk-in fridge, chicken batch…" />
            {isTemp && <Field form={form} name="reading" label="Reading (°F)" type="number" step="0.1" hint={ranges?.[kind] ? `Safe range ${ranges[kind][0]}–${ranges[kind][1]} °F` : undefined} />}
            <SelectField form={form} name="result" label="Result" options={[{ value: 'auto', label: isTemp ? 'From the reading' : 'Pass' }, { value: 'pass', label: 'Pass' }, { value: 'fail', label: 'Fail' }]} />
            {failing && <p className="rounded-lg bg-red-50 dark:bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">This check fails. Record the corrective action.</p>}
            <Field form={form} name="correctiveAction" label="Corrective action" placeholder={failing ? 'Required' : 'Optional'} />
            <Button type="submit" loading={log.isPending}>Save check</Button>
            <ErrorText error={log.error} />
          </form>
        </Card>
        <Card>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><DateRangeBar value={range} onChange={setRange} /><Stat label="Failed checks" value={list.data?.failed ?? 0} /></div>
          {list.isLoading ? <Spinner /> : <Table rows={list.data?.rows || []} columns={[
            { key: 'createdAt', label: 'When', render: (r) => new Date(r.createdAt).toLocaleString() },
            { key: 'kind', label: 'Check', render: (r) => kindLabel[r.kind] || r.kind },
            { key: 'subject', label: 'What' },
            { key: 'reading', label: 'Reading', align: 'right', render: (r) => (r.reading !== null && r.reading !== undefined ? `${Number(r.reading)}${r.unit ? ` °${r.unit}` : ''}` : '—') },
            { key: 'passed', label: 'Result', render: (r) => <Badge tone={r.passed ? 'green' : 'red'}>{r.passed ? 'pass' : 'fail'}</Badge> },
            { key: 'correctiveAction', label: 'Action', render: (r) => r.correctiveAction || '' },
          ]} empty="No checks recorded in this period." />}
          <ErrorText error={list.error} />
        </Card>
      </div>
    </div>
  );
}
