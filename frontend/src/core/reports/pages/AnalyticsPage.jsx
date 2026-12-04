import { useState } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { date, money, qty } from '../../../shared/utils/format.js';
import { Badge, Card, ErrorText, Input, PageHeader, Spinner, Stat, Table } from '../../../shared/ui/index.jsx';
import { reportsApi } from '../api/reports.api.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const iso = (d) => d.toISOString().slice(0, 10);
const change = (v) => (v === null || v === undefined ? 'no earlier data' : `${v > 0 ? '+' : ''}${v}% vs before`);
const TONE = { A: 'green', B: 'blue', C: 'slate' };

/** Advanced analytics: this period vs the one before, ABC items, margins, slow movers and busy hours. */
export function AnalyticsPage() {
  const { ent } = useAuth();
  const cur = ent?.currency;
  const [range, setRange] = useState(() => ({ from: iso(new Date(Date.now() - 29 * 86400000)), to: iso(new Date()) }));
  const r = useApi(() => reportsApi.advanced(range), [range.from, range.to]);
  const d = r.data;
  const max = Math.max(1, ...(d?.heatmap || []).map((h) => h.netCents));
  const hours = d?.heatmap?.length ? [Math.min(...d.heatmap.map((h) => h.hour)), Math.max(...d.heatmap.map((h) => h.hour))] : [8, 20];
  const cell = (dow, hour) => d.heatmap.find((h) => h.dow === dow && h.hour === hour);
  return (
    <div>
      <PageHeader title="Advanced analytics" subtitle="Which items earn the money, where the margin is, what is not selling, and when the store is busy." />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Input label="From" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <Input label="To" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        {d && <p className="pb-2 text-sm text-slate-500 dark:text-slate-400">Compared with {date(`${d.range.previousFrom}T12:00:00`)} – {date(`${d.range.previousTo}T12:00:00`)}</p>}
      </div>
      <ErrorText error={r.error} />
      {r.loading ? <Spinner /> : d && <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Net sales" value={money(d.compare.current.netCents, cur)} sub={change(d.compare.change.netCents)} />
          <Stat label="Bills" value={d.compare.current.bills} sub={change(d.compare.change.bills)} />
          <Stat label="Average bill" value={money(d.compare.current.avgBillCents, cur)} sub={change(d.compare.change.avgBillCents)} />
          <Stat label="Gross profit" value={money(d.compare.current.grossProfitCents, cur)} sub={`${d.compare.current.marginPct}% margin`} />
          <Stat label="Customers on bills" value={d.compare.current.customers} sub={change(d.compare.change.customers)} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="ABC items (by sales)">
            <p className="mb-2 text-sm text-slate-500 dark:text-slate-400">A = the items making 80% of sales (never let them run out); C = the long tail (review range and shelf space).</p>
            <div className="mb-3 flex flex-wrap gap-2 text-sm">{d.abc.classes.map((c) => <span key={c.class} className="rounded-lg border px-2 py-1 dark:border-white/10"><Badge tone={TONE[c.class]}>{c.class}</Badge> {c.items} items · {money(c.revenueCents, cur)}</span>)}</div>
            <Table rowKey="id" rows={d.abc.items.slice(0, 15)} empty="No sales in this period." columns={[
              { key: 'class', label: '', render: (x) => <Badge tone={TONE[x.class]}>{x.class}</Badge> },
              { key: 'name', label: 'Item' },
              { key: 'qty', label: 'Sold', align: 'right', render: (x) => qty(x.qty) },
              { key: 'revenueCents', label: 'Sales', align: 'right', render: (x) => money(x.revenueCents, cur) },
              { key: 'sharePct', label: 'Share', align: 'right', render: (x) => `${x.sharePct}%` },
            ]} />
          </Card>
          <Card title="Margin by category">
            <Table rowKey="category" rows={d.margins} empty="No sales in this period." columns={[
              { key: 'category', label: 'Category' },
              { key: 'revenueCents', label: 'Sales', align: 'right', render: (x) => money(x.revenueCents, cur) },
              { key: 'marginCents', label: 'Gross profit', align: 'right', render: (x) => money(x.marginCents, cur) },
              { key: 'marginPct', label: 'Margin', align: 'right', render: (x) => `${x.marginPct}%` },
            ]} />
            {d.lowMargin.length > 0 && <>
              <h3 className="mb-1 mt-4 text-sm font-semibold">Lowest-margin items</h3>
              <Table rowKey="id" rows={d.lowMargin.slice(0, 5)} columns={[{ key: 'name', label: 'Item' }, { key: 'revenueCents', label: 'Sales', align: 'right', render: (x) => money(x.revenueCents, cur) }, { key: 'marginPct', label: 'Margin', align: 'right', render: (x) => `${x.marginPct}%` }]} />
            </>}
          </Card>
          <Card title={`Slow movers (no sale in ${d.slowMovers.days} days)`}>
            <p className="mb-2 text-sm text-slate-500 dark:text-slate-400">{money(d.slowMovers.stockValueCents, cur)} of stock is sitting still. Mark it down, move it, or stop reordering it.</p>
            <Table rowKey="id" rows={d.slowMovers.items.slice(0, 15)} empty="Everything in stock has sold recently." columns={[
              { key: 'name', label: 'Item' },
              { key: 'onHand', label: 'On hand', align: 'right', render: (x) => qty(x.onHand) },
              { key: 'stockValueCents', label: 'Stock value', align: 'right', render: (x) => money(x.stockValueCents, cur) },
              { key: 'lastSoldAt', label: 'Last sold', render: (x) => (x.lastSoldAt ? date(x.lastSoldAt) : 'Never') },
            ]} />
          </Card>
          <Card title="Busy hours (net sales by weekday and hour)">
            {!d.heatmap.length ? <p className="text-sm text-slate-500 dark:text-slate-400">No sales in this period.</p> : <>
              <div className="overflow-x-auto">
                <table className="text-xs" aria-label="Sales by weekday and hour">
                  <thead><tr><th />{Array.from({ length: hours[1] - hours[0] + 1 }, (_, i) => <th key={i} className="px-0.5 font-normal text-slate-500 dark:text-slate-400">{hours[0] + i}</th>)}</tr></thead>
                  <tbody>{DAYS.map((name, i) => <tr key={name}><th className="pr-2 text-left font-normal text-slate-500 dark:text-slate-400">{name}</th>
                    {Array.from({ length: hours[1] - hours[0] + 1 }, (_, j) => { const c = cell(i + 1, hours[0] + j); const a = c ? 0.15 + 0.85 * (c.netCents / max) : 0;
                      return <td key={j} className="p-[1px]"><div title={c ? `${name} ${hours[0] + j}:00 · ${money(c.netCents, cur)} · ${c.bills} bills` : `${name} ${hours[0] + j}:00 · no sales`} className="h-6 w-6 rounded-[4px] bg-slate-100 dark:bg-white/5" style={c ? { background: `color-mix(in srgb, var(--brand) ${Math.round(a * 100)}%, transparent)` } : undefined} /></td>; })}
                  </tr>)}</tbody>
                </table>
              </div>
              <p className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">Less <span className="inline-block h-3 w-16 rounded" style={{ background: 'linear-gradient(90deg, color-mix(in srgb, var(--brand) 15%, transparent), var(--brand))' }} /> More · hover a square for the amount</p>
            </>}
          </Card>
        </div>
      </div>}
    </div>
  );
}
