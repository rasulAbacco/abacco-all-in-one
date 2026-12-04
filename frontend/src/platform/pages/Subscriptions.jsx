import { useState } from 'react';
import { papi } from '../platformApi.js';
import { usePlatform } from '../PlatformApp.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { date, money, toCentsInput } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';

const TONE = { TRIAL: 'blue', ACTIVE: 'green', GRACE: 'amber', LIMITED: 'amber', SUSPENDED: 'red', CANCELLED: 'red' };

/** Subscriptions: filter by status or expiry; change plan, extend, record a manual payment, change status. */
export function Subscriptions() {
  const { can } = usePlatform();
  const [status, setStatus] = useState('');
  const [expiring, setExpiring] = useState('');
  const list = useApi(() => papi.get('/subscriptions', { query: { status: status || undefined, expiringDays: expiring || undefined, limit: 100 } }).then((r) => r.data), [status, expiring]);
  const plans = useApi(() => papi.get('/plans').then((r) => r.data), []);
  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState(null);
  const [v, setV] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn) => { setBusy(true); setError(null); try { await fn(); setMode(null); setSel(null); setV({}); list.reload(); } catch (e) { setError(e); } finally { setBusy(false); } };
  const open = (s, m) => { setSel(s); setMode(m); setV({}); setError(null); };
  return (
    <div>
      <PageHeader title="Subscriptions" actions={<><Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'All statuses' }, ...Object.keys(TONE).map((s) => ({ value: s, label: s.toLowerCase() }))]} /><Select aria-label="Expiring" value={expiring} onChange={(e) => setExpiring(e.target.value)} options={[{ value: '', label: 'Any period end' }, { value: '7', label: 'Ends within 7 days' }, { value: '30', label: 'Ends within 30 days' }]} /></>} />
      <ErrorText error={list.error} />
      {list.loading ? <Spinner /> : <Table rows={list.data || []} columns={[
        { key: 'business', label: 'Business', render: (s) => s.business?.name || '—' }, { key: 'plan', label: 'Plan', render: (s) => s.plan?.name },
        { key: 'status', label: 'Status', render: (s) => <Badge tone={TONE[s.status]}>{s.status.toLowerCase()}</Badge> },
        { key: 'price', label: 'Price', align: 'right', render: (s) => `${money(s.priceCents, s.currency)} / ${s.interval === 'YEARLY' ? 'yr' : 'mo'}` },
        { key: 'currentPeriodEnd', label: 'Period end', render: (s) => `${date(s.currentPeriodEnd)}${s.planState?.daysLeft != null ? ` (${s.planState.daysLeft} d)` : ''}` },
        { key: 'x', label: '', render: (s) => can('subscriptions.manage') && <div className="flex gap-1"><Button size="sm" variant="secondary" onClick={() => open(s, 'plan')}>Plan</Button><Button size="sm" variant="secondary" onClick={() => open(s, 'extend')}>Extend</Button><Button size="sm" variant="secondary" onClick={() => open(s, 'pay')}>Payment</Button><Button size="sm" variant="ghost" onClick={() => open(s, 'status')}>Status</Button></div> }]} empty="No subscriptions." />}
      <Modal open={!!mode} title={sel?.business?.name || ''} onClose={() => setMode(null)} footer={<Button loading={busy} onClick={() => run(() => {
        if (mode === 'plan') return papi.post(`/subscriptions/${sel.id}/plan`, { planKey: v.planKey, interval: v.interval || undefined });
        if (mode === 'extend') return papi.post(`/subscriptions/${sel.id}/extend`, { days: Number(v.days), reason: v.reason || '' });
        if (mode === 'pay') return papi.post(`/subscriptions/${sel.id}/payments`, { amountCents: toCentsInput(v.amount || '0'), method: v.method || 'manual', reference: v.reference || undefined, months: Number(v.months) || 1 }, { idempotent: true });
        return papi.post(`/subscriptions/${sel.id}/status`, { status: v.status, reason: v.reason || '' });
      })}>Save</Button>}>
        <div className="grid gap-3">
          {mode === 'plan' && <><Select label="Plan" value={v.planKey || ''} onChange={(e) => setV({ ...v, planKey: e.target.value })} options={[{ value: '', label: 'Choose' }, ...(plans.data || []).filter((p) => !p.isArchived).map((p) => ({ value: p.key, label: `${p.name} · ${money(p.monthlyPriceCents, p.currency)}/mo` }))]} /><Select label="Billing" value={v.interval || ''} onChange={(e) => setV({ ...v, interval: e.target.value })} options={[{ value: '', label: 'Keep current' }, { value: 'MONTHLY', label: 'Monthly' }, { value: 'YEARLY', label: 'Yearly' }]} /></>}
          {mode === 'extend' && <><Input label="Days" type="number" min="1" value={v.days || ''} onChange={(e) => setV({ ...v, days: e.target.value })} /><Input label="Reason (logged)" value={v.reason || ''} onChange={(e) => setV({ ...v, reason: e.target.value })} /></>}
          {mode === 'pay' && <><Input label="Amount" inputMode="decimal" value={v.amount || ''} onChange={(e) => setV({ ...v, amount: e.target.value })} /><Select label="Method" value={v.method || 'manual'} onChange={(e) => setV({ ...v, method: e.target.value })} options={['manual', 'bank_transfer', 'card', 'upi', 'cash'].map((m) => ({ value: m, label: m.replace('_', ' ') }))} /><Input label="Months covered" type="number" min="1" value={v.months || '1'} onChange={(e) => setV({ ...v, months: e.target.value })} /><Input label="Reference" value={v.reference || ''} onChange={(e) => setV({ ...v, reference: e.target.value })} /></>}
          {mode === 'status' && <><Select label="Status" value={v.status || ''} onChange={(e) => setV({ ...v, status: e.target.value })} options={[{ value: '', label: 'Choose' }, ...['ACTIVE', 'GRACE', 'LIMITED', 'SUSPENDED', 'CANCELLED'].map((s) => ({ value: s, label: s.toLowerCase() }))]} /><Input label="Reason (logged)" value={v.reason || ''} onChange={(e) => setV({ ...v, reason: e.target.value })} /></>}
          <ErrorText error={error} />
        </div>
      </Modal>
    </div>
  );
}
