import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, PageHeader, Spinner, Table } from '../../../../../shared/ui/index.jsx';
import { date, money } from '../../../../../shared/utils/format.js';
import { useQuotes } from '../hooks/useTrade.js';
import { QUOTE_LABEL } from '../utils/trade.rules.js';

const FILTERS = [['', 'Open'], ['draft', 'Draft'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['expired', 'Expired'], ['converted', 'Invoiced'], ['declined', 'Declined'], ['cancelled', 'Cancelled']];
export const QUOTE_TONE = { draft: 'slate', sent: 'blue', accepted: 'violet', declined: 'amber', converted: 'green', cancelled: 'slate', expired: 'red' };
const OPEN = ['draft', 'sent', 'accepted', 'expired'];

/** Quotes / estimates for contractors and walk-ins. Open ones can be sent, accepted and turned into an invoice. */
export function QuotesPage() {
  const { ent } = useAuth();
  const nav = useNavigate();
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const q = useQuotes({ status: filter || undefined, q: search.trim() || undefined });
  const rows = (q.data || []).filter((r) => filter || OPEN.includes(r.status));
  return (
    <div>
      <PageHeader title="Quotes" subtitle="Estimates at today's (or trade) prices. Turn an accepted quote into an invoice on account, or send it to the till."
        actions={<Button onClick={() => nav('/retail/quotes/new')}>New quote</Button>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="tablist" aria-label="Quote status">
          {FILTERS.map(([k, label]) => <button key={k || 'open'} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${filter === k ? 'bg-white shadow-sm dark:bg-[#151918]' : 'text-slate-600 dark:text-slate-300'}`}>{label}</button>)}
        </div>
        <input aria-label="Search quotes" placeholder="Quote number or customer" className="ml-auto w-64 rounded-xl border px-3 py-1.5 text-sm dark:border-white/10 dark:bg-white/5" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {q.isLoading && <Spinner />}
      <ErrorText error={q.error} />
      {q.data && (
        <Card>
          <Table rows={rows} onRowClick={(r) => nav(`/retail/quotes/${r.id}`)} empty={filter ? 'No quotes here.' : 'No open quotes. Make one for a contractor or a walk-in customer.'} columns={[
            { key: 'number', label: 'Quote', render: (r) => <span className="font-medium">{r.number}</span> },
            { key: 'customerName', label: 'Customer', render: (r) => r.customerName || <span className="text-slate-400">Walk-in</span> },
            { key: 'createdAt', label: 'Date', render: (r) => date(r.createdAt) },
            { key: 'validUntil', label: 'Valid until', render: (r) => (r.validUntil ? date(`${r.validUntil}T12:00:00`) : '') },
            { key: 'items', label: 'Items', align: 'right', render: (r) => r.lines.length },
            { key: 'totalCents', label: 'Total', align: 'right', render: (r) => money(r.totalCents, ent.currency) },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={QUOTE_TONE[r.status]}>{QUOTE_LABEL[r.status]}</Badge> },
          ]} />
        </Card>
      )}
    </div>
  );
}
