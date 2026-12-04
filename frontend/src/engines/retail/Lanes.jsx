import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { money } from '../../shared/utils/format.js';
import { Card, ErrorText, Input, PageHeader, Spinner, Stat, Table } from '../../shared/ui/index.jsx';

const today = () => new Date().toLocaleDateString('en-CA');
const cols = (cur) => [
  { key: 'name', label: 'Name' }, { key: 'bills', label: 'Bills', align: 'right' }, { key: 'items', label: 'Items', align: 'right' },
  { key: 'itemsPerMinute', label: 'Items / min', align: 'right', render: (x) => <b>{x.itemsPerMinute}</b> }, { key: 'itemsPerBill', label: 'Items / bill', align: 'right' },
  { key: 'ringMinutes', label: 'Ring time (min)', align: 'right' }, { key: 'avgBillCents', label: 'Avg bill', align: 'right', render: (x) => money(x.avgBillCents, cur) }, { key: 'netCents', label: 'Sales', align: 'right', render: (x) => money(x.netCents, cur) },
];

/** Front-end productivity: bills, items and items per minute by lane (register) and by cashier. */
export function Lanes() {
  const { ent } = useAuth();
  const cur = ent.currency;
  const [range, setRange] = useState({ from: today(), to: today() });
  const r = useApi(() => api.get('/retail/reports/lanes', { query: range }).then((x) => x.data), [range.from, range.to]);
  return (
    <div>
      <PageHeader title="Lanes & cashiers" subtitle="Items per minute is items scanned ÷ time from first scan to payment (parked bills capped at 20 minutes)." />
      <div className="mb-4 flex flex-wrap items-end gap-2"><Input label="From" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /><Input label="To" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div>
      <ErrorText error={r.error} />
      {r.loading ? <Spinner /> : r.data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3"><Stat label="Bills" value={r.data.totals.bills} /><Stat label="Items" value={r.data.totals.items} /><Stat label="Items per minute" value={r.data.totals.itemsPerMinute} /></div>
          <Card title="By lane (register)"><Table rowKey="name" rows={r.data.lanes} columns={cols(cur)} empty="No till sales in this range." /></Card>
          <Card title="By cashier"><Table rowKey="name" rows={r.data.cashiers} columns={cols(cur)} empty="No till sales in this range." /></Card>
        </div>)}
    </div>
  );
}
