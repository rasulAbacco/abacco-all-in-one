import { Card, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { money, pct } from '../../../../../shared/utils/format.js';

const p = (v) => (v === null || v === undefined ? '—' : pct(v));
const kind = (t) => t.replace('_', ' ').toLowerCase();

/** Covers, dayparts, hours, order types, table turns, kitchen times, voids & comps, labour vs sales. */
export function SummaryReport({ data: d, currency: cur }) {
  const m = (c) => money(c || 0, cur);
  const t = d.totals;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Net sales" value={m(t.netSalesCents)} sub={`${t.orders} orders`} />
        <Stat label="Covers" value={t.covers} sub={`avg ${t.avgPerCoverCents === null ? '—' : m(t.avgPerCoverCents)} / cover`} />
        <Stat label="Average check" value={t.avgCheckCents === null ? '—' : m(t.avgCheckCents)} />
        <Stat label="Table turns" value={d.tables.avgTurns} sub={d.tables.avgMinutes ? `${d.tables.avgMinutes} min per turn` : undefined} />
        <Stat label="Labour" value={p(t.labourPercent)} sub={m(t.labourCents)} />
        <Stat label="Tips" value={m(t.tipsCents)} sub={t.serviceChargeCents ? `service ${m(t.serviceChargeCents)}` : undefined} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Dayparts"><Table rows={d.dayparts} columns={[{ key: 'label', label: 'Daypart', render: (r) => `${r.label} (${r.startHour}–${r.endHour}h)` }, { key: 'orders', label: 'Orders', align: 'right' }, { key: 'covers', label: 'Covers', align: 'right' }, { key: 'netSalesCents', label: 'Sales', align: 'right', render: (r) => m(r.netSalesCents) }, { key: 'avg', label: 'Per cover', align: 'right', render: (r) => (r.avgPerCoverCents === null ? '—' : m(r.avgPerCoverCents)) }]} /></Card>
        <Card title="Order types"><Table rows={d.byOrderType} columns={[{ key: 'orderType', label: 'Type', render: (r) => kind(r.orderType) }, { key: 'orders', label: 'Orders', align: 'right' }, { key: 'netSalesCents', label: 'Sales', align: 'right', render: (r) => m(r.netSalesCents) }]} empty="No sales." /></Card>
        <Card title="Sales by hour"><Table rows={d.byHour} columns={[{ key: 'hour', label: 'Hour', render: (r) => `${String(r.hour).padStart(2, '0')}:00` }, { key: 'orders', label: 'Orders', align: 'right' }, { key: 'covers', label: 'Covers', align: 'right' }, { key: 'netSalesCents', label: 'Sales', align: 'right', render: (r) => m(r.netSalesCents) }]} empty="No sales." /></Card>
        <Card title="Kitchen times"><Table rows={d.kitchen} columns={[{ key: 'station', label: 'Station' }, { key: 'tickets', label: 'Tickets', align: 'right' }, { key: 'avgMinutes', label: 'Avg min', align: 'right' }, { key: 'p90Minutes', label: '90th pct', align: 'right' }, { key: 'targetMinutes', label: 'Target', align: 'right' }, { key: 'latePercent', label: 'Late', align: 'right', render: (r) => p(r.latePercent) }]} empty="No kitchen tickets." /></Card>
        <Card title="Tables"><Table rows={d.tables.rows} columns={[{ key: 'name', label: 'Table' }, { key: 'capacity', label: 'Seats', align: 'right' }, { key: 'turns', label: 'Turns', align: 'right' }, { key: 'covers', label: 'Covers', align: 'right' }, { key: 'avgMinutes', label: 'Avg min', align: 'right', render: (r) => Math.round(r.avgMinutes) }, { key: 'netSalesCents', label: 'Sales', align: 'right', render: (r) => m(r.netSalesCents) }]} /></Card>
        <Card title="Voids & comps">
          <div className="mb-3 grid grid-cols-3 gap-3"><Stat label="Voided items" value={d.voids.lineCount} sub={m(d.voids.lineValueCents)} /><Stat label="Voided bills" value={d.voids.orders?.count ?? 0} sub={m(d.voids.orders?.valueCents)} /><Stat label="Comps" value={d.comps.count} sub={m(d.comps.valueCents)} /></div>
          <Table rows={[...d.voids.lines.map((r) => ({ ...r, type: 'void' })), ...d.comps.reasons.map((r) => ({ ...r, type: 'comp' }))]} columns={[{ key: 'type', label: '' }, { key: 'reason', label: 'Reason' }, { key: 'count', label: 'Count', align: 'right' }, { key: 'valueCents', label: 'Value', align: 'right', render: (r) => m(r.valueCents) }]} empty="None." />
        </Card>
      </div>
      <Card title="Labour vs sales"><Table rows={d.labour} columns={[{ key: 'day', label: 'Day' }, { key: 'netSalesCents', label: 'Sales', align: 'right', render: (r) => m(r.netSalesCents) }, { key: 'covers', label: 'Covers', align: 'right' }, { key: 'labourHours', label: 'Hours', align: 'right' }, { key: 'labourCents', label: 'Labour', align: 'right', render: (r) => m(r.labourCents) }, { key: 'labourPercent', label: 'Labour %', align: 'right', render: (r) => p(r.labourPercent) }, { key: 'splh', label: 'Sales / labour hr', align: 'right', render: (r) => (r.salesPerLabourHourCents === null ? '—' : m(r.salesPerLabourHourCents)) }]} empty="No sales or clocked hours." /></Card>
    </div>
  );
}
