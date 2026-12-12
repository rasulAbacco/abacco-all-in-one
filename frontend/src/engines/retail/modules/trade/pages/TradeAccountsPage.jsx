import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Button, Card, ErrorText, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { LedgerModal } from '../../../../../core/crm/components/LedgerModal.jsx';
import { tradeApi } from '../api/trade.api.js';
import { useTradeAccounts, useTradeMutation } from '../hooks/useTrade.js';
import { StandingBadge } from '../components/StandingBadge.jsx';
import { StatementModal } from '../components/StatementModal.jsx';
import { TradeAccountModal } from '../components/TradeAccountModal.jsx';

/**
 * Contractor (trade) accounts. Each contractor buys at trade prices on a running account: bills charged to the
 * account at the till or from a quote, payments taken here. Shows what each owes, credit left and who is overdue.
 */
export function TradeAccountsPage() {
  const { ent, can } = useAuth();
  const [showInactive, setShowInactive] = useState(false);
  const [dialog, setDialog] = useState(null); // 'new' | { edit } | { statement } | { pay }
  const q = useTradeAccounts({ includeInactive: showInactive || undefined });
  const pay = useTradeMutation(tradeApi.payment, { onSuccess: () => setDialog(null) });
  const m = (c) => money(c || 0, ent.currency);
  const rows = q.data?.data || [];
  const sum = q.data?.summary;
  return (
    <div>
      <PageHeader title="Trade accounts" subtitle="Contractors buying on account at trade prices: balances, credit limits, payment terms and statements."
        actions={<div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setShowInactive((v) => !v)}>{showInactive ? 'Hide closed' : 'Show closed'}</Button>
          {can('retail.trade.manage') && <Button onClick={() => setDialog('new')}>New contractor</Button>}
        </div>} />
      {q.isLoading && <Spinner />}
      <ErrorText error={q.error} />
      {sum && (
        <div className="mb-4 grid gap-3 sm:grid-cols-4">
          <Stat label="Contractors" value={sum.accounts} />
          <Stat label="Owed to you" value={m(sum.owedCents)} />
          <Stat label="Overdue" value={sum.overdue} sub={sum.overdue ? 'past their payment terms' : 'none'} />
          <Stat label="Over credit limit" value={sum.overLimit} />
        </div>
      )}
      {q.data && (
        <Card>
          <Table rows={rows} rowKey="customerId" empty="No contractor accounts yet. Open one to sell on account at trade prices." columns={[
            { key: 'name', label: 'Contractor', render: (r) => <div><div className="font-medium">{r.company || r.name}</div><div className="text-xs text-slate-500 dark:text-slate-400">{[r.company ? r.name : null, r.contactName, r.phone].filter(Boolean).join(' · ')}</div></div> },
            { key: 'discountPercent', label: 'Trade price', render: (r) => (r.discountPercent ? `${r.discountPercent}% off list` : 'List price') },
            { key: 'termsDays', label: 'Terms', render: (r) => `${r.termsDays} days` },
            { key: 'balanceCents', label: 'Owes', align: 'right', render: (r) => <span aria-label={`Owes ${r.name}`} className={r.balanceCents > 0 ? 'font-semibold' : ''}>{m(r.balanceCents)}</span> },
            { key: 'creditLimitCents', label: 'Limit', align: 'right', render: (r) => (r.creditLimitCents ? m(r.creditLimitCents) : 'No limit') },
            { key: 'availableCents', label: 'Credit left', align: 'right', render: (r) => (r.availableCents === null ? '—' : m(r.availableCents)) },
            { key: 'status', label: 'Standing', render: (r) => (r.isActive ? <StandingBadge account={r} /> : <span className="text-xs text-slate-500">Closed</span>) },
            { key: 'actions', label: '', render: (r) => (
              <div className="flex flex-wrap justify-end gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setDialog({ statement: r })}>Statement</Button>
                {can('loyalty.points.adjust') && can('payments.payment.take') && r.balanceCents > 0 && <Button size="sm" variant="secondary" onClick={() => setDialog({ pay: r })}>Take payment</Button>}
                {can('retail.quote.manage') && <Link className="rounded-xl border px-2.5 py-1.5 text-sm hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5" to={`/retail/quotes/new?customer=${r.customerId}`}>New quote</Link>}
                {can('retail.trade.manage') && <Button size="sm" variant="secondary" onClick={() => setDialog({ edit: r })}>Terms</Button>}
              </div>
            ) },
          ]} />
        </Card>
      )}
      {(dialog === 'new' || dialog?.edit) && <TradeAccountModal account={dialog.edit} currency={ent.currency} onClose={() => setDialog(null)} />}
      {dialog?.statement && <StatementModal account={dialog.statement} onClose={() => setDialog(null)} />}
      {dialog?.pay && (
        <LedgerModal kind="house" currency={ent.currency} customer={{ name: dialog.pay.company || dialog.pay.name, houseBalanceCents: dialog.pay.balanceCents, creditLimitCents: dialog.pay.creditLimitCents }}
          onClose={() => setDialog(null)} onSave={(body) => pay.mutateAsync({ customerId: dialog.pay.customerId, ...body })} />
      )}
    </div>
  );
}
