import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { date, dateTime, money } from '../../../shared/utils/format.js';
import { Badge, Button, Card, ErrorText, Input, PageHeader, Select, Spinner, Stat, Table } from '../../../shared/ui/index.jsx';
import { crmApi } from '../api/crm.api.js';
import { LedgerModal } from '../components/LedgerModal.jsx';

const NOTE_KINDS = [['note', 'Note'], ['reminder', 'Reminder'], ['communication', 'Call / message'], ['complaint', 'Complaint'], ['feedback', 'Feedback']];
const LEDGER_TYPE = { earn: 'Earned', redeem: 'Redeemed', adjust: 'Adjusted', clawback: 'Refund clawback', reversal: 'Reversed', charge: 'Charged', payment: 'Payment' };

/** One customer: spend and visits, loyalty points, house account, notes and reminders (CRM), recent purchases. */
export function CustomerProfilePage() {
  const { id } = useParams();
  const { ent, can, hasModule } = useAuth();
  const cur = ent?.currency;
  const c = useApi(() => crmApi.customer(id), [id]);
  const [modal, setModal] = useState(null);
  const [note, setNote] = useState({ kind: 'note', body: '', dueAt: '' });
  const [error, setError] = useState(null);
  const act = async (fn) => { setError(null); try { await fn(); await c.reload(); } catch (e) { setError(e); } };
  if (c.loading) return <Spinner />;
  if (!c.data) return <ErrorText error={c.error} />;
  const x = c.data;
  const crm = hasModule('crm') && can('crm.note.manage');
  const ledger = (x.ledger || []).filter((l) => (l.ledger === 'loyalty' && hasModule('loyalty')) || (l.ledger === 'house' && hasModule('houseAccounts')));
  return (
    <div>
      <PageHeader title={x.name} subtitle={[x.phone, x.email, x.company].filter(Boolean).join(' · ') || 'Customer'} actions={<Link to="/customers" className="text-sm text-slate-600 underline dark:text-slate-300">All customers</Link>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total spent" value={money(x.totalSpentCents, cur)} />
        <Stat label="Visits" value={x.visits} sub={x.lastVisitAt ? `Last ${date(x.lastVisitAt)}` : 'No visits yet'} />
        {hasModule('loyalty') && <Stat label="Loyalty points" value={Number(x.loyaltyPoints)} />}
        {hasModule('houseAccounts') && <Stat label="House account owes" value={money(x.houseBalanceCents, cur)} sub={Number(x.creditLimitCents) > 0 ? `Limit ${money(x.creditLimitCents, cur)}` : 'No limit set'} />}
      </div>
      <ErrorText error={error} />
      <div className="grid gap-4 lg:grid-cols-2">
        {(hasModule('loyalty') || hasModule('houseAccounts')) && (
          <Card title="Account" actions={<div className="flex gap-2">
            {hasModule('houseAccounts') && can('loyalty.points.adjust') && <Button size="sm" onClick={() => setModal('house')}>House account</Button>}
            {hasModule('loyalty') && can('loyalty.points.adjust') && <Button size="sm" variant="secondary" onClick={() => setModal('loyalty')}>Adjust points</Button>}
          </div>}>
            <Table rowKey="id" rows={ledger.slice(0, 30)} empty="No points or account activity yet." columns={[
              { key: 'when', label: 'When', render: (l) => dateTime(l.createdAt) },
              { key: 'what', label: 'What', render: (l) => <span>{l.ledger === 'house' ? 'Account' : 'Points'} · {LEDGER_TYPE[l.type] || l.type}{l.note ? <span className="block text-xs text-slate-500 dark:text-slate-400">{l.note}</span> : null}</span> },
              { key: 'amount', label: 'Amount', align: 'right', render: (l) => (l.ledger === 'house' ? money(l.amount, cur) : Number(l.amount)) },
              { key: 'after', label: 'Balance', align: 'right', render: (l) => (l.ledger === 'house' ? money(l.balanceAfter, cur) : Number(l.balanceAfter)) },
            ]} />
          </Card>)}
        {hasModule('crm') && (
          <Card title="Notes & reminders">
            {crm && <form className="mb-3 grid gap-2 sm:grid-cols-[140px_1fr]" onSubmit={(e) => { e.preventDefault(); act(async () => { await crmApi.addNote(id, { kind: note.kind, body: note.body.trim(), ...(note.kind === 'reminder' && note.dueAt ? { dueAt: new Date(`${note.dueAt}T09:00:00`).toISOString(), status: 'open' } : {}) }); setNote({ kind: 'note', body: '', dueAt: '' }); }); }}>
              <Select label="Kind" value={note.kind} onChange={(e) => setNote({ ...note, kind: e.target.value })} options={NOTE_KINDS.map(([value, label]) => ({ value, label }))} />
              <Input label="Note" value={note.body} onChange={(e) => setNote({ ...note, body: e.target.value })} placeholder="e.g. Prefers organic milk; orders party trays" />
              {note.kind === 'reminder' && <Input label="Remind on" type="date" value={note.dueAt} onChange={(e) => setNote({ ...note, dueAt: e.target.value })} />}
              <div className="flex items-end sm:col-span-2 sm:justify-end"><Button type="submit" size="sm" disabled={!note.body.trim()}>Add note</Button></div>
            </form>}
            <ul className="divide-y text-sm dark:divide-white/10">
              {(x.notes || []).map((n) => (
                <li key={n.id} className="flex items-start gap-2 py-2">
                  <Badge tone={n.kind === 'complaint' ? 'red' : n.kind === 'reminder' ? 'amber' : 'slate'}>{NOTE_KINDS.find(([k]) => k === n.kind)?.[1] || n.kind}</Badge>
                  <div className="min-w-0 flex-1"><p className="whitespace-pre-wrap">{n.body}</p><p className="text-xs text-slate-500 dark:text-slate-400">{dateTime(n.createdAt)}{n.dueAt ? ` · due ${date(n.dueAt)}` : ''}{n.status ? ` · ${n.status}` : ''}</p></div>
                  {crm && n.kind === 'reminder' && n.status !== 'done' && <Button size="sm" variant="ghost" onClick={() => act(() => crmApi.updateNote(n.id, { status: 'done' }))}>Done</Button>}
                </li>))}
              {!(x.notes || []).length && <li className="py-3 text-slate-500 dark:text-slate-400">No notes yet.</li>}
            </ul>
          </Card>)}
        <Card title="Recent purchases" className="lg:col-span-2">
          <Table rowKey="id" rows={x.orders || []} empty="No purchases yet." columns={[
            { key: 'number', label: 'Sale', render: (o) => <span className="font-mono">{o.number}</span> },
            { key: 'createdAt', label: 'When', render: (o) => dateTime(o.createdAt) },
            { key: 'status', label: 'Status', render: (o) => <Badge>{String(o.status).toLowerCase().replace('_', ' ')}</Badge> },
            { key: 'totalCents', label: 'Total', align: 'right', render: (o) => money(o.totalCents, cur) },
          ]} />
        </Card>
      </div>
      {modal && <LedgerModal kind={modal} customer={x} currency={cur} onClose={() => setModal(null)} onSave={async (b) => { await crmApi.postLedger(id, b); setModal(null); await c.reload(); }} />}
    </div>
  );
}
