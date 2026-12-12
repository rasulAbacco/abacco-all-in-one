import { SalesBars } from '../../shared/ui/SalesBars.jsx';
import { api } from '../../shared/api/client.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { money, pct } from '../../shared/utils/format.js';
import { Card, ErrorText, PageHeader, Spinner, Stat } from '../../shared/ui/index.jsx';

const WIDGET_LABELS = {
  tables: 'Tables', kitchen: 'Kitchen queue', reservationsToday: 'Reservations today', heldBills: 'Held bills', expiringBatches: 'Batches expiring in 7 days',
  openServiceJobs: 'Open service jobs', openQuotes: 'Open quotes', occupancy: 'Room occupancy', arrivalsToday: 'Arrivals today', licencesExpiring30d: 'Licences expiring in 30 days',
  deliveriesToday: 'Deliveries today', appointmentsToday: 'Appointments today', beds: 'Beds', revenueToday: 'Revenue today',
};

/** Single-series 7-day bars: one hue, thin rounded bars on a baseline, hover tooltip, values also in the table toggle. */

function widgetValue(key, v, currency) {
  if (v === null || v === undefined) return null;
  if (key === 'revenueToday') return money(v, currency);
  if (key === 'occupancy') return `${pct(v.occupancyPercent)} (${v.OCCUPIED || 0}/${v.total})`;
  if (typeof v === 'object') return Object.entries(v).map(([k, n]) => `${k.toLowerCase().replace(/_/g, ' ')}: ${n}`).join(' · ') || '0';
  return String(v);
}

export function Dashboard() {
  const { ent } = useAuth();
  const { data, error, loading } = useApi(() => api.get('/dashboard').then((r) => r.data), [ent?.businessId]);
  const cur = ent?.currency || 'USD';
  if (loading) return <Spinner />;
  if (error) return <ErrorText error={error} />;
  const t = data.today?.totals;
  return (
    <div className="space-y-4">
      <PageHeader title={`Good ${new Date().getHours() < 12 ? 'morning' : 'afternoon'}`} subtitle={`${ent.businessName} · ${ent.typeConfig?.name}`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {t && <Stat label="Net sales today" value={money(t.netCents, cur)} sub={`${t.orders} orders`} />}
        {t && <Stat label="Average ticket" value={money(t.averageTicketCents, cur)} />}
        <Stat label="Open orders" value={data.openOrders?.count ?? 0} sub={`${money(data.openOrders?.dueCents, cur)} due`} />
        <Stat label="Open registers" value={data.openRegisters} />
        {data.lowStock !== null && <Stat label="Low stock items" value={data.lowStock} />}
        {data.pendingExpenses !== null && <Stat label="Expenses to approve" value={data.pendingExpenses} />}
        {Object.entries(data.widgets).map(([k, v]) => { const val = widgetValue(k, v, cur); return val === null ? null : <Stat key={k} label={WIDGET_LABELS[k] || k} value={<span className="text-base">{val}</span>} />; })}
      </div>
      {data.last7Days && <Card title="Net sales, last 7 days"><SalesBars rows={data.last7Days} currency={cur} /></Card>}
      {data.today?.topProducts?.length > 0 && <Card title="Top items today"><ul className="text-sm">{data.today.topProducts.map((p) => <li key={p.name} className="flex justify-between border-b py-1 last:border-0"><span>{p.name}</span><span className="tabular-nums">{p.quantity} · {money(p.netCents, cur)}</span></li>)}</ul></Card>}
    </div>
  );
}
