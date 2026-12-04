import { useState } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { date, money, toCentsInput } from '../../../shared/utils/format.js';
import { Badge, Button, Card, ErrorText, Input, Modal, PageHeader, Select, Spinner, Stat, Table } from '../../../shared/ui/index.jsx';
import { crmApi } from '../api/crm.api.js';

const newCode = () => `GC${Math.random().toString(36).slice(2, 6).toUpperCase()}${Date.now().toString(36).slice(-4).toUpperCase()}`;

/** Loyalty & gift cards: sell or give gift cards, look up a balance, and set how points are earned and spent. */
export function LoyaltyPage() {
  const { ent, can } = useAuth();
  const cur = ent?.currency;
  const [tab, setTab] = useState('cards');
  const [q, setQ] = useState('');
  const cards = useApi(() => (tab === 'cards' ? crmApi.giftCards(q.trim() || undefined) : Promise.resolve(null)), [tab, q]);
  const [issue, setIssue] = useState(false);
  const [notice, setNotice] = useState(null);
  return (
    <div>
      <PageHeader title="Loyalty & gift cards" subtitle="Customers earn points on every paid sale (with a customer on the bill) and can pay with points or a gift card at the till."
        actions={tab === 'cards' && can('loyalty.giftcard.manage') && <Button onClick={() => setIssue(true)}>Sell a gift card</Button>} />
      <div className="mb-4 flex gap-1" role="tablist">{[['cards', 'Gift cards'], ['points', 'Points rules']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`rounded-full px-3 py-1 text-sm ${tab === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border text-slate-600 dark:border-white/15 dark:text-slate-300'}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {notice && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">{notice}</p>}
      {tab === 'cards' && <>
        {cards.data?.summary && <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Gift cards" value={cards.data.summary.cards} /><Stat label="Outstanding balance" value={money(cards.data.summary.outstandingCents, cur)} sub="Owed to card holders" /></div>}
        <div className="mb-3 max-w-sm"><Input label="Find a card" placeholder="Type or scan the card code" value={q} onChange={(e) => setQ(e.target.value.toUpperCase())} /></div>
        <ErrorText error={cards.error} />
        {cards.loading ? <Spinner /> : <div className="rounded-2xl border bg-white p-2 dark:border-white/10 dark:bg-[#151918]"><Table rowKey="id" rows={cards.data?.data || []} empty="No gift cards yet." columns={[
          { key: 'code', label: 'Code', render: (c) => <span className="font-mono">{c.code}</span> },
          { key: 'createdAt', label: 'Issued', render: (c) => date(c.createdAt) },
          { key: 'status', label: '', render: (c) => (c.balanceCents > 0 ? <Badge tone="green">active</Badge> : <Badge>used up</Badge>) },
          { key: 'balanceCents', label: 'Balance', align: 'right', render: (c) => money(c.balanceCents, cur) },
        ]} /></div>}
      </>}
      {tab === 'points' && <PointsRules cur={cur} canEdit={can('settings.business.manage')} />}
      {issue && <IssueModal cur={cur} onClose={() => setIssue(false)} onDone={(c, paidBy) => { setIssue(false); setNotice(`Gift card ${c.code} for ${money(c.balanceCents, cur)} ${paidBy === 'COMPLIMENTARY' ? 'given' : `sold (${paidBy.toLowerCase()})`}.`); cards.reload(); }} />}
    </div>
  );
}

function IssueModal({ cur, onClose, onDone }) {
  const [f, setF] = useState({ code: newCode(), amount: '', paidBy: 'CASH' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const cents = toCentsInput(f.amount);
  const save = async () => {
    setBusy(true); setError(null);
    try { const r = await crmApi.issueGiftCard({ code: f.code.trim(), amountCents: cents, paidBy: f.paidBy }); onDone({ ...r, code: f.code.trim(), balanceCents: r?.balanceCents ?? cents }, f.paidBy); } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <Modal open title="Sell a gift card" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!(cents > 0) || f.code.trim().length < 4} onClick={save}>Issue {cents > 0 ? money(cents, cur) : ''} card</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Card code (scan a card or keep this one)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
        <Input label="Amount" inputMode="decimal" placeholder="25.00" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
        <Select label="Paid by" value={f.paidBy} onChange={(e) => setF({ ...f, paidBy: e.target.value })} options={[{ value: 'CASH', label: 'Cash (goes in the drawer)' }, { value: 'CARD', label: 'Card' }, { value: 'COMPLIMENTARY', label: 'Free (promotion / goodwill)' }]} />
      </div>
      <ErrorText error={error} />
    </Modal>
  );
}

function PointsRules({ cur, canEdit }) {
  const r = useApi(() => crmApi.loyalty(), []);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  if (r.loading) return <Spinner />;
  const v = f || { pointsPerUnit: String(r.data?.pointsPerUnit ?? 1), pointValueCents: String(r.data?.pointValueCents ?? 1) };
  const save = async () => {
    setBusy(true); setError(null); setSaved(false);
    try { await crmApi.saveLoyalty({ pointsPerUnit: Number(v.pointsPerUnit), pointValueCents: Math.round(Number(v.pointValueCents)) }); setSaved(true); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const per = Number(v.pointsPerUnit) || 0; const val = Number(v.pointValueCents) || 0;
  return (
    <Card title="Points rules" className="max-w-xl">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={`Points per ${money(100, cur)} spent`} inputMode="decimal" value={v.pointsPerUnit} disabled={!canEdit} onChange={(e) => setF({ ...v, pointsPerUnit: e.target.value })} />
        <Input label="Value of 1 point (cents)" inputMode="numeric" value={v.pointValueCents} disabled={!canEdit} onChange={(e) => setF({ ...v, pointValueCents: e.target.value })} />
      </div>
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">A {money(5000, cur)} shop earns {Math.floor(50 * per)} points, worth {money(Math.floor(50 * per) * val, cur)} at the till ({per && val ? `${Math.round(per * val * 100) / 100}% back` : 'no reward'}).</p>
      <ErrorText error={error} />
      {canEdit && <div className="mt-3 flex items-center gap-3"><Button loading={busy} onClick={save}>Save rules</Button>{saved && <span role="status" className="text-sm text-emerald-700 dark:text-emerald-300">Saved. New sales use these rules.</span>}</div>}
    </Card>
  );
}
