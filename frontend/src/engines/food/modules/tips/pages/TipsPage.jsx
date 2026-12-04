import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { newKey } from '../../../../../shared/api/client.js';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Button, Card, ErrorText, Modal, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { useFoodSettings } from '../../settings/hooks/useFoodSettings.js';
import { poolRuleSchema } from '../validation/tips.schema.js';
import { useDistributeTips, useTipDistribution, useTipDistributions, useTipPool, useTipSummary } from '../hooks/useTips.js';
import { PoolLines } from '../components/PoolLines.jsx';

/**
 * Tips: what was tipped per server and tender, the tip pool for a period (by hours worked or equal, optional
 * positions) with a preview, and finalized payouts (immutable; a period can be paid out once).
 */
export function TipsPage() {
  const { ent, can } = useAuth();
  const cur = ent.currency;
  const [tab, setTab] = useState('summary');
  const [range, setRange] = useState({ from: daysAgoIso(6), to: todayIso() });
  const [viewId, setViewId] = useState(null);
  const [key, setKey] = useState(newKey);
  const settings = useFoodSettings();
  const summary = useTipSummary(range);
  const history = useTipDistributions();
  const form = useForm({ resolver: zodResolver(poolRuleSchema), defaultValues: { basis: 'hours', poolPercent: 100, positions: '', note: '' } });
  useEffect(() => { const t = settings.data?.tipPool; if (t) form.reset({ basis: t.basis, poolPercent: t.poolPercent, positions: (t.positions || []).join(', '), note: '' }); }, [settings.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rule, setRule] = useState(null);
  const pool = useTipPool({ ...range, ...(rule || {}) }, tab === 'pool');
  const distribute = useDistributeTips({ onSuccess: (d) => { setKey(newKey()); setViewId(d.id); setTab('history'); } });
  const manage = can('food.tips.manage');
  const p = pool.data;
  return (
    <div>
      <PageHeader title="Tips" subtitle="Card tips and declared cash tips, the tip pool and payouts." />
      <div className="mb-3"><DateRangeBar value={range} onChange={(r) => { setRange(r); setKey(newKey()); }} /></div>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'summary', label: 'By server' }, ...(manage ? [{ key: 'pool', label: 'Tip pool' }] : []), { key: 'history', label: 'Payouts', badge: history.data?.length }]} />
      {tab === 'summary' && (summary.isLoading ? <Spinner /> : (
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-3"><Stat label="Tips on payments" value={money(summary.data?.totalCents || 0, cur)} />{(summary.data?.byMethod || []).slice(0, 2).map((m) => <Stat key={m.method} label={m.method.toLowerCase().replace('_', ' ')} value={money(m.tipsCents, cur)} />)}</div>
          <Card title="By server"><Table rows={summary.data?.byServer || []} columns={[{ key: 'name', label: 'Server' }, { key: 'payments', label: 'Payments', align: 'right' }, { key: 'tipsCents', label: 'Tips', align: 'right', render: (r) => money(r.tipsCents, cur) }]} empty="No tips in this period." /></Card>
          <ErrorText error={summary.error} />
        </div>
      ))}
      {tab === 'pool' && manage && (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Card title="Pool rule">
            <form className="grid gap-3" onSubmit={form.handleSubmit((v) => setRule({ basis: v.basis, poolPercent: v.poolPercent, positions: v.positions }))}>
              <SelectField form={form} name="basis" label="Share the pool" options={[{ value: 'hours', label: 'By hours worked' }, { value: 'equal', label: 'Equally' }]} />
              <Field form={form} name="poolPercent" label="Percent of tips pooled" type="number" min="0" max="100" hint="The rest stays with whoever earned it." />
              <Field form={form} name="positions" label="Positions in the pool" placeholder="server, bartender, busser" hint="Empty = everyone who worked." />
              <Field form={form} name="note" label="Note on the payout" />
              <Button type="submit" variant="secondary">Preview</Button>
            </form>
          </Card>
          <Card title="Preview">
            {pool.isLoading ? <Spinner /> : p && (
              <>
                <div className="mb-3 grid gap-3 sm:grid-cols-4"><Stat label="Card tips" value={money(p.cardTipsCents, cur)} /><Stat label="Cash declared" value={money(p.cashDeclaredCents, cur)} /><Stat label="Pooled" value={money(p.pooledCents, cur)} /><Stat label="Unassigned" value={money(p.unassignedCents, cur)} sub="No staff record / nobody eligible" /></div>
                <PoolLines lines={p.lines} currency={cur} />
                {p.alreadyDistributed ? <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">This period overlaps payout {p.alreadyDistributed.number}; it cannot be paid out twice.</p> : (
                  <Button className="mt-3" disabled={!p.lines.length || p.totalTipsCents <= 0} loading={distribute.isPending} onClick={() => distribute.mutate({ key: `tips-${key}`, ...range, basis: p.rule.basis, poolPercent: p.rule.poolPercent, positions: p.rule.positions, note: form.getValues('note') || undefined })}>Finalize payout of {money(p.totalTipsCents, cur)}</Button>
                )}
              </>
            )}
            <ErrorText error={pool.error || distribute.error} />
          </Card>
        </div>
      )}
      {tab === 'history' && (history.isLoading ? <Spinner /> : <Card><Table rows={history.data || []} onRowClick={(d) => setViewId(d.id)} columns={[
        { key: 'number', label: 'Payout' }, { key: 'period', label: 'Period', render: (d) => `${new Date(d.periodFrom).toLocaleDateString()} – ${new Date(new Date(d.periodTo).getTime() - 1).toLocaleDateString()}` },
        { key: 'basis', label: 'Basis' }, { key: 'pooledCents', label: 'Pooled', align: 'right', render: (d) => money(d.pooledCents, cur) },
        { key: 'totalTipsCents', label: 'Total tips', align: 'right', render: (d) => money(d.totalTipsCents, cur) },
      ]} empty="No payouts yet." /></Card>)}
      {viewId && <PayoutModal id={viewId} currency={cur} onClose={() => setViewId(null)} />}
    </div>
  );
}

function PayoutModal({ id, currency, onClose }) {
  const d = useTipDistribution(id);
  return (
    <Modal open wide title={d.data ? `Tip payout ${d.data.number}` : 'Tip payout'} onClose={onClose}>
      {d.isLoading ? <Spinner /> : d.data && <><p className="mb-2 text-sm text-slate-600 dark:text-slate-300">{d.data.basis === 'hours' ? 'By hours worked' : 'Equal shares'} · {Number(d.data.poolPercent)}% pooled{d.data.note ? ` · ${d.data.note}` : ''}</p><PoolLines lines={d.data.lines} currency={currency} /></>}
      <ErrorText error={d.error} />
    </Modal>
  );
}
