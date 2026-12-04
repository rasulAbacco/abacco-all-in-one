import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { dateTime, money, toCentsInput } from '../../shared/utils/format.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { Button, Card, ErrorText, Input, PageHeader, Select, Spinner, Stat, Table } from '../../shared/ui/index.jsx';

const DENOMS = [10000, 5000, 2000, 1000, 500, 100, 25, 10, 5, 1];

/** Open a till with a float, record cash in/out, count down with denominations and close (Z report). */
export function Cash() {
  const { ent, can } = useAuth();
  const cur = ent.currency;
  const regs = useApi(() => api.get('/cash/registers').then((r) => r.data), []);
  const [registerId, setRegisterId] = useState('');
  const reg = registerId || regs.data?.[0]?.id || '';
  const current = useApi(() => (reg ? api.get('/cash/sessions/current', { query: { registerId: reg } }).then((r) => r.data) : Promise.resolve(null)), [reg]);
  const history = useApi(() => api.get('/cash/sessions', { query: { status: 'closed' } }).then((r) => r.data), []);
  const [float, setFloat] = useState('');
  const [mv, setMv] = useState({ type: 'cash_in', amount: '', reason: '' });
  const [count, setCount] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [zReport, setZ] = useState(null);
  const act = async (fn) => { setBusy(true); setError(null); try { const r = await fn(); current.reload(); history.reload(); return r; } catch (e) { setError(e); } finally { setBusy(false); } };
  const counted = DENOMS.reduce((a, d) => a + d * (Number(count[d]) || 0), 0);
  const s = current.data;
  if (regs.loading) return <Spinner />;
  return (
    <div>
      <PageHeader title="Cash register" subtitle="Open the till, record cash movements and close with a count." />
      {(regs.data || []).length > 1 && <Select className="mb-3 w-64" label="Register" value={reg} onChange={(e) => setRegisterId(e.target.value)} options={regs.data.map((r) => ({ value: r.id, label: r.name }))} />}
      {!regs.data?.length && <p className="text-sm text-slate-500 dark:text-slate-400">No registers yet. Add one in Settings.</p>}
      <ErrorText error={error || current.error} />
      {current.loading ? <Spinner /> : !s ? (reg && can('cash.session.open') && (
        <Card title="Open the till" className="max-w-md">
          <Input label="Opening float" inputMode="decimal" value={float} onChange={(e) => setFloat(e.target.value)} />
          <Button className="mt-3" loading={busy} onClick={() => act(() => api.post('/cash/sessions', { registerId: reg, openingFloatCents: toCentsInput(float) || 0 }, { idempotent: true })).then((r) => { if (r) { setZ(null); setFloat(''); } })}>Open register</Button>
        </Card>)) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={`Open since ${dateTime(s.openedAt)}`}>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Opening float" value={money(s.summary.openingFloatCents, cur)} />
              <Stat label="Cash sales" value={money(s.summary.cashSalesCents, cur)} />
              <Stat label="Cash in / out" value={`${money(s.summary.cashInCents, cur)} / ${money(s.summary.cashOutCents, cur)}`} />
              <Stat label="Expected in drawer" value={money(s.summary.expectedCashCents, cur)} />
            </div>
            <h3 className="mt-4 mb-2 text-sm font-semibold">Cash movement</h3>
            <div className="grid gap-2 sm:grid-cols-3">
              <Select value={mv.type} onChange={(e) => setMv({ ...mv, type: e.target.value })} aria-label="Movement type" options={[['cash_in', 'Cash in'], ['cash_out', 'Cash out'], ['payout', 'Payout'], ['drop', 'Safe drop'], ['no_sale', 'No sale']].map(([value, label]) => ({ value, label }))} />
              <Input placeholder="Amount" inputMode="decimal" value={mv.amount} onChange={(e) => setMv({ ...mv, amount: e.target.value })} aria-label="Amount" />
              <Input placeholder="Reason" value={mv.reason} onChange={(e) => setMv({ ...mv, reason: e.target.value })} aria-label="Reason" />
            </div>
            {bridge.isPaired() && <Button className="mt-2 mr-2" variant="secondary" loading={busy} onClick={() => act(async () => { await api.post(`/cash/sessions/${s.id}/movements`, { type: 'no_sale', amountCents: 0, reason: 'Drawer opened from back office' }, { idempotent: true }); await bridge.openDrawer(); })}>Open drawer (no sale)</Button>}
            <Button className="mt-2" variant="secondary" loading={busy} disabled={mv.reason.trim().length < 2} onClick={() => act(() => api.post(`/cash/sessions/${s.id}/movements`, { type: mv.type, amountCents: toCentsInput(mv.amount) || 0, reason: mv.reason }, { idempotent: true })).then(() => setMv({ type: 'cash_in', amount: '', reason: '' }))}>Record</Button>
          </Card>
          {can('cash.session.close') && <Card title="Close & count">
            <div className="grid grid-cols-2 gap-2">{DENOMS.map((d) => <Input key={d} label={money(d, cur)} type="number" min="0" value={count[d] || ''} onChange={(e) => setCount({ ...count, [d]: e.target.value })} />)}</div>
            <div className="mt-3 flex justify-between text-sm"><span>Counted</span><span className="font-semibold tabular-nums">{money(counted, cur)}</span></div>
            <div className="flex justify-between text-sm"><span>Difference</span><span className={`tabular-nums ${counted - s.summary.expectedCashCents ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-300'}`}>{money(counted - s.summary.expectedCashCents, cur)}</span></div>
            <Button className="mt-3" variant="danger" loading={busy} onClick={async () => { const r = await act(() => api.post(`/cash/sessions/${s.id}/close`, { countedCashCents: counted, denominations: Object.fromEntries(Object.entries(count).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])) }, { idempotent: true })); if (r) { setZ(r.data); setCount({}); } }}>Close register</Button>
          </Card>}
        </div>)}
      {zReport && <Card title="Closed" className="mt-4"><p className="text-sm">Expected {money(zReport.expectedCashCents ?? 0, cur)} · counted {money(zReport.countedCashCents ?? 0, cur)} · over/short {money(zReport.overShortCents ?? 0, cur)}</p></Card>}
      <h2 className="mt-6 mb-2 font-semibold">Closed sessions</h2>
      <Table rows={history.data || []} columns={[
        { key: 'openedAt', label: 'Opened', render: (r) => dateTime(r.openedAt) }, { key: 'closedAt', label: 'Closed', render: (r) => dateTime(r.closedAt) },
        { key: 'expectedCashCents', label: 'Expected', align: 'right', render: (r) => money(r.expectedCashCents ?? 0, cur) },
        { key: 'countedCashCents', label: 'Counted', align: 'right', render: (r) => money(r.countedCashCents ?? 0, cur) },
        { key: 'overShortCents', label: 'Over / short', align: 'right', render: (r) => money(r.overShortCents ?? 0, cur) }]} empty="No closed sessions yet." />
    </div>
  );
}
