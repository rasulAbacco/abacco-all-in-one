import { papi } from '../platformApi.js';
import { useApi } from '../../shared/hooks/useApi.js';
import { money } from '../../shared/utils/format.js';
import { Card, ErrorText, PageHeader, Spinner, Stat, Table } from '../../shared/ui/index.jsx';
import { SalesBars } from '../../shared/ui/SalesBars.jsx';

export function PlatformDashboard() {
  const d = useApi(() => papi.get('/dashboard').then((r) => r.data), []);
  if (d.loading) return <Spinner />;
  if (!d.data) return <ErrorText error={d.error} />;
  const x = d.data;
  return (
    <div className="space-y-4">
      <PageHeader title="Overview" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Accounts" value={x.accounts.total} sub={`${x.accounts.new30d} new in 30 days`} />
        <Stat label="MRR" value={money(x.subscriptions.mrrCents, 'USD')} sub={`${x.subscriptions.paying} paying`} />
        <Stat label="Trials ending in 7 days" value={x.subscriptions.trialsExpiring7d} />
        <Stat label="GMV last 24 h" value={money(x.activity.gmv24hCents, 'USD')} sub={`${x.activity.orders24h} orders`} />
        <Stat label="API requests today" value={x.activity.apiRequestsToday} sub={`${x.activity.apiErrorsToday} errors`} />
        <Stat label="Open tickets" value={x.health.openTickets} />
        <Stat label="Errors 24 h" value={x.health.errors24h} />
        <Stat label="Failed jobs 24 h" value={x.health.failedJobs24h} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Sign-ups, last 30 days"><SignupBars rows={x.accounts.signups} /></Card>
        <Card title="Businesses by type"><Table rowKey="type" rows={x.businesses.byType} columns={[{ key: 'type', label: 'Type', render: (r) => r.type.replace(/_/g, ' ').toLowerCase() }, { key: 'engine', label: 'Engine' }, { key: 'count', label: 'Count', align: 'right' }]} /></Card>
        <Card title="Subscriptions by status"><Table rowKey="status" rows={x.subscriptions.byStatus} columns={[{ key: 'status', label: 'Status' }, { key: 'count', label: 'Count', align: 'right' }]} /></Card>
        <Card title="Accounts by status"><Table rowKey="status" rows={x.accounts.byStatus} columns={[{ key: 'status', label: 'Status' }, { key: 'count', label: 'Count', align: 'right' }]} /></Card>
      </div>
    </div>
  );
}

function SignupBars({ rows }) {
  const data = (rows || []).map((r) => ({ bucket: r.day, count: r.count }));
  return <SalesBars rows={data} valueKey="count" format={(v) => `${v} sign-ups`} countLabel="" label="Sign-ups per day" empty="No sign-ups in the last 30 days." tickFormat={(b) => b.slice(8, 10)} />;
}
