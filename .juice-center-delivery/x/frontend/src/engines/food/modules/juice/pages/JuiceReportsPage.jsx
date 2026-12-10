import { useState } from 'react';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Card, ErrorText, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { useJuiceReport } from '../hooks/useJuice.js';
import { formatQty } from '../utils/juice.rules.js';

/**
 * Juice report: fruit used through recipes and production runs against fruit wasted (waste % per item), waste
 * by reason, sales by size, top items, and combos with what customers picked and the saving they got.
 */
export function JuiceReportsPage() {
  const { ent } = useAuth();
  const [range, setRange] = useState({ from: daysAgoIso(6), to: todayIso() });
  const q = useJuiceReport(range);
  const d = q.data;
  const m = (c) => money(c || 0, ent.currency);
  const wastePct = d && d.totals.usedCostCents + d.totals.wastedCostCents ? Math.round((d.totals.wastedCostCents / (d.totals.usedCostCents + d.totals.wastedCostCents)) * 1000) / 10 : 0;
  return (
    <div>
      <PageHeader title="Juice reports" subtitle="Fruit used and wasted, waste by reason, sizes and combos." />
      <div className="mb-4"><DateRangeBar value={range} onChange={setRange} /></div>
      {q.isLoading && <Spinner />}
      <ErrorText error={q.error} />
      {d && (
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Fruit used (at cost)" value={m(d.totals.usedCostCents)} />
            <Stat label="Fruit wasted (at cost)" value={m(d.totals.wastedCostCents)} sub={`${wastePct}% of fruit out`} />
            <Stat label="All waste logged" value={m(d.totals.wasteLogCostCents)} sub="incl. juices and bottles" />
            <Stat label="Combos sold" value={d.combos.reduce((s, c) => s + c.sold, 0)} sub={`saved customers ${m(d.combos.reduce((s, c) => s + c.savingCents, 0))}`} />
          </div>
          <Card title="Fruit: used vs wasted">
            <Table rowKey="productId" rows={d.fruit} columns={[
              { key: 'name', label: 'Item' },
              { key: 'receivedQty', label: 'Received', align: 'right', render: (r) => formatQty(r.receivedQty, r.unit) },
              { key: 'usedQty', label: 'Used', align: 'right', render: (r) => formatQty(r.usedQty, r.unit) },
              { key: 'wastedQty', label: 'Wasted', align: 'right', render: (r) => formatQty(r.wastedQty, r.unit) },
              { key: 'wastePercent', label: 'Waste %', align: 'right', render: (r) => <span className={r.wastePercent >= 10 ? 'font-semibold text-red-600' : ''}>{r.wastePercent}%</span> },
              { key: 'wastedCostCents', label: 'Waste cost', align: 'right', render: (r) => m(r.wastedCostCents) },
            ]} empty="No fruit moved in this period." />
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Waste by reason">
              <Table rowKey="kind" rows={d.wasteByKind} columns={[{ key: 'label', label: 'Reason' }, { key: 'entries', label: 'Entries', align: 'right' }, { key: 'costCents', label: 'Cost', align: 'right', render: (r) => m(r.costCents) }]} empty="No waste logged." />
            </Card>
            <Card title="Sales by size">
              <Table rowKey="size" rows={d.sizes} columns={[{ key: 'size', label: 'Size' }, { key: 'quantity', label: 'Sold', align: 'right' }, { key: 'netCents', label: 'Sales', align: 'right', render: (r) => m(r.netCents) }]} empty="No sized drinks sold." />
            </Card>
          </div>
          <Card title="Combos">
            <Table rowKey="productId" rows={d.combos} columns={[
              { key: 'name', label: 'Combo' }, { key: 'sold', label: 'Sold', align: 'right' }, { key: 'netCents', label: 'Sales', align: 'right', render: (r) => m(r.netCents) },
              { key: 'savingCents', label: 'Customer saving', align: 'right', render: (r) => m(r.savingCents) },
              { key: 'choices', label: 'Most picked', render: (r) => r.choices.slice(0, 3).map((c) => `${c.name} ×${c.quantity}`).join(', ') || '—' },
            ]} empty="No combos set up." />
          </Card>
          <Card title="Top items">
            <Table rowKey="name" rows={d.topItems} columns={[{ key: 'name', label: 'Item' }, { key: 'quantity', label: 'Sold', align: 'right' }, { key: 'netCents', label: 'Sales', align: 'right', render: (r) => m(r.netCents) }]} empty="No sales in this period." />
          </Card>
        </div>
      )}
    </div>
  );
}
