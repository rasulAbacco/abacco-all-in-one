import { Link } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { date, money } from '../../../shared/utils/format.js';
import { ErrorText, PageHeader, Spinner, Stat, Table } from '../../../shared/ui/index.jsx';
import { crmApi } from '../api/crm.api.js';

/** House accounts: customers who buy on account (pay later), what each owes and against which limit. */
export function HouseAccountsPage() {
  const { ent } = useAuth();
  const cur = ent?.currency;
  const d = useApi(() => crmApi.dues(), []);
  return (
    <div>
      <PageHeader title="House accounts" subtitle="Customers who buy on account. Charge a sale to the account at the till (House account tender); take payments from the customer's page." />
      {d.data?.summary && <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Customers owing" value={d.data.summary.customers} /><Stat label="Total owed" value={money(d.data.summary.totalCents, cur)} /></div>}
      <ErrorText error={d.error} />
      {d.loading ? <Spinner /> : <div className="rounded-2xl border bg-white p-2 dark:border-white/10 dark:bg-[#151918]"><Table rowKey="id" rows={d.data?.data || []} empty="Nobody owes anything." columns={[
        { key: 'name', label: 'Customer', render: (c) => <Link className="font-medium underline-offset-2 hover:underline" to={`/customers/${c.id}`}>{c.name}</Link> },
        { key: 'phone', label: 'Phone' },
        { key: 'lastVisitAt', label: 'Last visit', render: (c) => date(c.lastVisitAt) },
        { key: 'creditLimitCents', label: 'Limit', align: 'right', render: (c) => (Number(c.creditLimitCents) > 0 ? money(c.creditLimitCents, cur) : '—') },
        { key: 'houseBalanceCents', label: 'Owes', align: 'right', render: (c) => <span className={Number(c.creditLimitCents) > 0 && Number(c.houseBalanceCents) > Number(c.creditLimitCents) ? 'font-semibold text-red-600 dark:text-red-400' : 'font-semibold'}>{money(c.houseBalanceCents, cur)}</span> },
      ]} /></div>}
    </div>
  );
}
