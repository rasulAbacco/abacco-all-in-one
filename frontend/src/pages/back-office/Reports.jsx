import { useState } from 'react';
import { api, request } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { money, pct } from '../../shared/utils/format.js';
import { Button, Card, ErrorText, Input, PageHeader, Spinner, Stat, Table } from '../../shared/ui/index.jsx';
import { SalesBars } from '../../shared/ui/SalesBars.jsx';

const TABS = [
  { key: 'sales', label: 'Sales', perm: 'reports.sales.view' }, { key: 'products', label: 'Products', perm: 'reports.sales.view' },
  { key: 'staff', label: 'Staff', perm: 'reports.staff.view' }, { key: 'tax', label: 'Tax', perm: 'reports.finance.view' },
  { key: 'inventory', label: 'Inventory', perm: 'reports.inventory.view', module: 'inventory' }, { key: 'profit-loss', label: 'Profit & loss', perm: 'reports.finance.view' },
];
const iso = (d) => d.toISOString().slice(0, 10);

/** Reports with a date range, chart + table views and CSV export (server-generated, same numbers). */
export function Reports() {
  const { ent, can, hasModule } = useAuth();
  const tabs = TABS.filter((t) => can(t.perm) && (!t.module || hasModule(t.module)));
  const [tab, setTab] = useState(tabs[0]?.key || 'sales');
  const now = new Date();
  const [range, setRange] = useState({ from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) });
  const r = useApi(() => api.get(`/reports/${tab}`, { query: range }), [tab, range.from, range.to]);
  const [dlErr, setDlErr] = useState(null);
  const cur = ent.currency;
  const csv = async () => {
    setDlErr(null);
    try {
      const res = await request('GET', `/reports/${tab}`, { query: { ...range, format: 'csv' }, raw: true });
      if (!res.ok) throw new Error('Export failed.');
      const url = URL.createObjectURL(await res.blob());
      Object.assign(document.createElement('a'), { href: url, download: `${tab}-${range.from}-${range.to}.csv` }).click();
      URL.revokeObjectURL(url);
    } catch (e) { setDlErr(e); }
  };
  return (
    <div>
      <PageHeader title="Reports" actions={<><Input type="date" aria-label="From" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /><Input type="date" aria-label="To" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /><Button variant="secondary" onClick={csv}>Export CSV</Button></>} />
      <div className="mb-4 flex flex-wrap gap-1" role="tablist">{tabs.map((t) => <button key={t.key} role="tab" aria-selected={tab === t.key} className={`rounded-full px-3 py-1 text-sm ${tab === t.key ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white dark:bg-[#151918] border'}`} onClick={() => setTab(t.key)}>{t.label}</button>)}</div>
      <ErrorText error={r.error || dlErr} />
      {r.loading ? <Spinner /> : r.data && <ReportBody tab={tab} res={r.data} cur={cur} />}
    </div>
  );
}

function ReportBody({ tab, res, cur }) {
  const d = res.data;
  const m = (v) => money(v, cur);
  if (tab === 'sales') return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Net sales" value={m(d.totals.netCents)} sub={`${d.totals.orders} orders`} /><Stat label="Average ticket" value={m(d.totals.averageTicketCents)} />
        <Stat label="Tax collected" value={m(d.totals.taxCents)} /><Stat label="Refunds" value={m(d.totals.refundedCents)} sub={`${d.totals.voids} voids`} />
      </div>
      {d.basket && <div className="grid grid-cols-2 gap-3 md:grid-cols-4"><Stat label="Items per bill" value={Number(d.basket.unitsPerBill || 0).toFixed(1)} sub="basket size" /><Stat label="Lines per bill" value={Number(d.basket.linesPerBill || 0).toFixed(1)} /></div>}
      <Card title="Net sales by day"><SalesBars rows={d.series} currency={cur} label="Net sales by day" empty="No sales in this range." tickFormat={(b) => b.slice(5, 10)} /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="By payment method"><Table rowKey="method" rows={d.byPayment} columns={[{ key: 'method', label: 'Method' }, { key: 'count', label: 'Count', align: 'right' }, { key: 'amountCents', label: 'Amount', align: 'right', render: (x) => m(x.amountCents) }]} /></Card>
        <Card title="Top products"><Table rowKey="name" rows={d.topProducts} columns={[{ key: 'name', label: 'Product' }, { key: 'quantity', label: 'Qty', align: 'right', render: (x) => Number(x.quantity) }, { key: 'netCents', label: 'Net', align: 'right', render: (x) => m(x.netCents) }]} /></Card>
        <Card title="By category"><Table rowKey="category" rows={d.byCategory} columns={[{ key: 'category', label: 'Category', render: (x) => x.category || 'Uncategorised' }, { key: 'netCents', label: 'Net', align: 'right', render: (x) => m(x.netCents) }]} /></Card>
        {d.byHour && <Card title="Sales by hour"><SalesBars rows={d.byHour.map((h) => ({ bucket: `${String(h.hour).padStart(2, '0')}:00`, netCents: Number(h.netCents), orders: h.orders }))} currency={cur} label="Net sales by hour of day" empty="No sales in this range." tickFormat={(b) => b.slice(0, 2)} /></Card>}
        <Card title="By order type"><Table rowKey="orderType" rows={d.byOrderType} columns={[{ key: 'orderType', label: 'Type' }, { key: 'orders', label: 'Orders', align: 'right' }, { key: 'netCents', label: 'Net', align: 'right', render: (x) => m(x.netCents ?? x.totalCents) }]} /></Card>
      </div>
    </div>);
  if (tab === 'profit-loss') return (
    <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
      <Stat label="Revenue (ex tax)" value={m(d.revenueCents)} /><Stat label="Cost of goods" value={m(d.cogsCents)} />
      <Stat label="Waste" value={m(d.wasteCents)} /><Stat label="Gross profit" value={m(d.grossProfitCents)} sub={`${pct(d.grossMarginPercent)} margin`} />
      <Stat label="Expenses" value={m(d.expensesCents)} /><Stat label="Net profit" value={m(d.netProfitCents)} />
    </div>);
  if (tab === 'tax') return <Card title={`Net tax ${m(d.netTaxCents)} (refunded ${m(d.refundedTaxCents)})`}><Table rowKey="code" rows={d.collected} columns={[{ key: 'name', label: 'Tax' }, { key: 'rate', label: 'Rate', align: 'right', render: (x) => `${x.rate}%` }, { key: 'taxableCents', label: 'Taxable', align: 'right', render: (x) => m(x.taxableCents) }, { key: 'taxCents', label: 'Tax', align: 'right', render: (x) => m(x.taxCents) }]} /></Card>;
  const rows = res.rows || (Array.isArray(d) ? d : []);
  if (tab === 'inventory' && d?.expiringSoon) return (
    <div className="space-y-4">
      {d.expiringSoon.length > 0 && <Card title="Batches expiring in the next 14 days"><Table rows={d.expiringSoon} columns={[{ key: 'name', label: 'Item' }, { key: 'lotNumber', label: 'Lot' }, { key: 'expiresAt', label: 'Expires', render: (x) => String(x.expiresAt).slice(0, 10) }, { key: 'remainingQty', label: 'Left', align: 'right', render: (x) => Number(x.remainingQty) }]} /></Card>}
      <GenericTable res={res} rows={rows} m={m} />
    </div>);
  return <GenericTable res={res} rows={rows} m={m} />;
}

function GenericTable({ res, rows, m }) {
  const cols = (res.columns || Object.keys(rows[0] || {})).map((k) => ({ key: k, label: k.replace(/Cents$/, '').replace(/([A-Z])/g, ' $1').toLowerCase(), align: /Cents$|quantity|orders|Percent/.test(k) ? 'right' : undefined, render: (x) => (/Cents$/.test(k) ? m(x[k]) : /Percent$/.test(k) ? pct(x[k]) : typeof x[k] === 'object' ? JSON.stringify(x[k]) : x[k]) }));
  return <Card><Table rowKey={cols[0]?.key || 'id'} rows={rows} columns={cols} empty="No data in this range." /></Card>;
}
