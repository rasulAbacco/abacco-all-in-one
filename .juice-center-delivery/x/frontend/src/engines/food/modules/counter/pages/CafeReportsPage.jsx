import { useState } from 'react';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Card, ErrorText, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { useCafeReport } from '../hooks/useCounter.js';

const mins = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '—');

/** Café reports (counter service): sizes, busiest 15 minutes, speed of service, top drinks and options, remakes, stamps. */
export function CafeReportsPage() {
  const { ent } = useAuth();
  const [range, setRange] = useState({ from: daysAgoIso(6), to: todayIso() });
  const q = useCafeReport(range);
  const d = q.data;
  const m = (c) => money(c || 0, ent.currency);
  const peak = Math.max(1, ...(d?.quarterHours || []).map((r) => r.orders));
  return (
    <div>
      <PageHeader title={ent.labels?.counterReports || 'Café reports'} subtitle="Sales by size and by 15 minutes, speed of service, top drinks and options, remakes and the stamp card." />
      <div className="mb-3"><DateRangeBar value={range} onChange={setRange} /></div>
      {q.isLoading && <Spinner />}
      <ErrorText error={q.error} />
      {d && (
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="Avg time to ready" value={mins(d.speed.avgReadySeconds)} sub={`90% within ${mins(d.speed.p90ReadySeconds)} · ${d.speed.orders} orders`} />
            <Stat label="Avg time to hand-off" value={mins(d.speed.avgHandoffSeconds)} sub="sale → collected" />
            <Stat label="Busiest 15 minutes" value={d.busiestQuarter ? d.busiestQuarter.label : '—'} sub={d.busiestQuarter ? `${d.busiestQuarter.orders} orders · ${m(d.busiestQuarter.netSalesCents)}` : undefined} />
            <Stat label="Remakes" value={d.remakes.tickets} sub={`${d.remakes.items} drinks`} />
            <Stat label="Stamp card" value={`${d.stamps.freeDrinks} free`} sub={`${d.stamps.earned} stamps earned · ${d.stamps.redeemed} redeemed`} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Sales by size"><Table rowKey="size" rows={d.bySize} columns={[{ key: 'size', label: 'Size' }, { key: 'units', label: 'Cups', align: 'right' }, { key: 'netSalesCents', label: 'Sales', align: 'right', render: (r) => m(r.netSalesCents) }]} empty="No sales." /></Card>
            <Card title="Top drinks & items"><Table rowKey="name" rows={d.topItems} columns={[{ key: 'name', label: 'Item' }, { key: 'units', label: 'Sold', align: 'right' }, { key: 'netSalesCents', label: 'Sales', align: 'right', render: (r) => m(r.netSalesCents) }]} empty="No sales." /></Card>
            <Card title="Sales by 15 minutes">
              <ul className="grid max-h-96 gap-1 overflow-auto pr-1 text-sm" aria-label="Sales by 15 minutes">
                {d.quarterHours.map((r) => (
                  <li key={r.label} className="grid grid-cols-[3.5rem_1fr_5.5rem] items-center gap-2">
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">{r.label}</span>
                    <span className="h-3 rounded bg-[var(--brand,#7C4A2D)]/80" style={{ width: `${Math.max(4, (r.orders / peak) * 100)}%` }} title={`${r.orders} orders`} />
                    <span className="text-right tabular-nums">{r.orders} · {m(r.netSalesCents)}</span>
                  </li>
                ))}
                {!d.quarterHours.length && <li className="text-slate-500">No sales.</li>}
              </ul>
            </Card>
            <Card title="Speed of service by hour"><Table rowKey="hour" rows={d.speed.byHour} columns={[{ key: 'hour', label: 'Hour', render: (r) => `${String(r.hour).padStart(2, '0')}:00` }, { key: 'orders', label: 'Orders', align: 'right' }, { key: 'avgReadySeconds', label: 'Avg to ready', align: 'right', render: (r) => mins(r.avgReadySeconds) }, { key: 'p90ReadySeconds', label: '90th pct', align: 'right', render: (r) => mins(r.p90ReadySeconds) }, { key: 'avgHandoffSeconds', label: 'To hand-off', align: 'right', render: (r) => mins(r.avgHandoffSeconds) }]} empty="No barista tickets." /></Card>
            <Card title="Options & upcharges"><Table rows={d.modifiers.map((r) => ({ ...r, id: `${r.group}-${r.name}` }))} columns={[{ key: 'group', label: 'Group' }, { key: 'name', label: 'Option' }, { key: 'units', label: 'Times', align: 'right' }, { key: 'revenueCents', label: 'Upcharge', align: 'right', render: (r) => m(r.revenueCents) }]} empty="No options sold." /></Card>
          </div>
        </div>
      )}
    </div>
  );
}
