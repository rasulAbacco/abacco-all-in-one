import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { dateTime, money } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';
import { ReceiptModal } from '../../shared/pos/Receipt.jsx';
import { useManagerOverride } from '../../shared/pos/ManagerOverride.jsx';
import { ExchangePanel } from './ExchangePanel.jsx';

const REFUND_TO = { CASH: 'in cash', CARD: 'to the card', UPI: 'by UPI', STORE_CREDIT: 'as store credit', GIFT_CARD: 'to the gift card', HOUSE_ACCOUNT: 'to the house account', MOBILE_WALLET: 'to the wallet' };
const TONE = { PAID: 'green', OPEN: 'blue', HELD: 'amber', PARTIALLY_PAID: 'amber', VOIDED: 'red', REFUNDED: 'violet', PARTIALLY_REFUNDED: 'violet', MERGED: 'slate' };

/** Sales history with search and status filter; open a sale to reprint, refund items or refund in full. */
export function Orders() {
  const { ent } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const list = useApi(() => api.get('/orders', { query: { q: q || undefined, status: status || undefined, limit: 100 } }).then((r) => r.data), [q, status]);
  const [openId, setOpenId] = useState(null);
  return (
    <div>
      <PageHeader title="Sales & returns" subtitle="Find a sale to reprint the receipt, refund it or exchange items." />
      <div className="mb-3 flex flex-wrap gap-2">
        <Input className="w-64" placeholder="Bill number or customer" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search sales" />
        <Select className="w-48" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" options={[{ value: '', label: 'All statuses' }, ...Object.keys(TONE).map((s) => ({ value: s, label: s.replace('_', ' ').toLowerCase() }))]} />
      </div>
      <ErrorText error={list.error} />
      {list.loading ? <Spinner /> : <Table rows={list.data || []} onRowClick={(o) => setOpenId(o.id)} columns={[
        { key: 'number', label: 'Bill', render: (o) => <span className="font-mono">{o.number}</span> },
        { key: 'createdAt', label: 'Date', render: (o) => dateTime(o.closedAt || o.createdAt) },
        { key: 'orderType', label: 'Type', render: (o) => o.orderType.replace('_', ' ').toLowerCase() },
        { key: 'status', label: 'Status', render: (o) => <Badge tone={TONE[o.status]}>{o.status.replace('_', ' ').toLowerCase()}</Badge> },
        { key: 'totalCents', label: 'Total', align: 'right', render: (o) => money(o.totalCents, ent.currency) },
        { key: 'refundedCents', label: 'Refunded', align: 'right', render: (o) => (o.refundedCents ? money(o.refundedCents, ent.currency) : '') }]} empty="No sales match." />}
      {openId && <OrderDetail id={openId} onClose={() => { setOpenId(null); list.reload(); }} />}
    </div>
  );
}

function OrderDetail({ id, onClose }) {
  const { ent, can } = useAuth();
  const cur = ent.currency;
  const o = useApi(() => api.get(`/orders/${id}`).then((r) => r.data), [id]);
  const [mode, setMode] = useState(null);
  const [qty, setQty] = useState({});
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('ORIGINAL');
  const [restock, setRestock] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null); // last refund result: amount, method, store-credit code
  const override = useManagerOverride();
  const order = o.data;
  const refundable = (order?.lines || []).filter((l) => l.status === 'ACTIVE' && Number(l.quantity) > Number(l.refundedQty));
  const refund = async (all) => {
    setBusy(true); setError(null);
    const lines = Object.entries(qty).filter(([, v]) => Number(v) > 0).map(([orderLineId, v]) => ({ orderLineId, quantity: Number(v) }));
    try {
      const r = await override.run((headers) => api.post(`/orders/${id}/refunds`, all ? { all: true, reason, method, restock } : { lines, reason, method, restock }, { idempotent: true, headers }));
      setDone({ number: r.data.refund?.number, amountCents: r.data.amountCents, method: r.data.refund?.method, creditCode: r.data.creditCode });
      setMode(null); setQty({}); setReason(''); o.reload();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title={order ? `Sale ${order.number}` : 'Sale'} onClose={onClose} footer={order && <>
      <Button variant="secondary" onClick={() => setMode('receipt')}>Reprint</Button>
      {can('orders.refund.create') && ['PAID', 'PARTIALLY_REFUNDED'].includes(order.status) && <>
        <Button variant="secondary" onClick={() => { setDone(null); setMode('exchange'); }}>Exchange</Button>
        <Button variant="danger" onClick={() => { setDone(null); setMode('refund'); }}>Refund</Button>
      </>}
    </>}>
      {!order ? <Spinner /> : (
        <div className="space-y-3 text-sm">
          <div className="text-slate-600 dark:text-slate-300">{dateTime(order.closedAt || order.createdAt)} · {order.status.toLowerCase()} · {order.customer?.name || 'walk-in'}</div>
          <Table rows={order.lines} columns={[
            { key: 'name', label: 'Item', render: (l) => <span className={l.status !== 'ACTIVE' ? 'line-through text-slate-400' : ''}>{l.name}</span> },
            { key: 'quantity', label: 'Qty', align: 'right', render: (l) => `${Number(l.quantity)}${Number(l.refundedQty) ? ` (−${Number(l.refundedQty)})` : ''}` },
            { key: 'totalCents', label: 'Amount', align: 'right', render: (l) => money(l.totalCents, cur) }]} />
          <div className="flex justify-end gap-6 font-semibold"><span>Total {money(order.totalCents, cur)}</span>{order.refundedCents > 0 && <span className="text-violet-700 dark:text-violet-300">Refunded {money(order.refundedCents, cur)}</span>}</div>
          {order.payments?.length > 0 && <div className="text-slate-600 dark:text-slate-300">Paid: {order.payments.filter((p) => p.status !== 'VOIDED').map((p) => `${p.method.toLowerCase()} ${money(p.amountCents, cur)}`).join(', ')}</div>}
          {done && (
            <div role="status" className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-violet-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-100">
              <div className="font-semibold">Refund {done.number}: {money(done.amountCents, cur)} {REFUND_TO[done.method] || done.method?.toLowerCase()}</div>
              {done.method === 'CASH' && <div>Give {money(done.amountCents, cur)} back from the drawer.</div>}
              {done.creditCode && <div>Store credit code: <span className="font-mono text-base font-semibold">{done.creditCode}</span> (give this code to the customer; it pays like a gift card).</div>}
            </div>)}
          {mode === 'exchange' && <ExchangePanel order={order} onDone={() => o.reload()} onCancel={() => setMode(null)} />}
          {mode === 'refund' && (
            <div className="rounded-xl border p-3">
              <h3 className="mb-2 font-semibold">Refund items</h3>
              {refundable.map((l) => (
                <div key={l.id} className="mb-1 flex items-center gap-2"><span className="flex-1">{l.name} <span className="text-slate-500 dark:text-slate-400">(max {Number(l.quantity) - Number(l.refundedQty)})</span></span>
                  <input aria-label={`Refund quantity for ${l.name}`} className="w-20 rounded border px-2 py-1" type="number" min="0" step="any" max={Number(l.quantity) - Number(l.refundedQty)} value={qty[l.id] || ''} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })} /></div>))}
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                <Select label="Refund to" value={method} onChange={(e) => setMethod(e.target.value)} options={['ORIGINAL', 'CASH', 'CARD', 'STORE_CREDIT'].map((m) => ({ value: m, label: m.replace('_', ' ').toLowerCase() }))} />
                <label className="mt-6 flex items-center gap-2"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} /> Put items back in stock</label>
              </div>
              <ErrorText error={error} />
              <div className="mt-2 flex gap-2"><Button loading={busy} disabled={reason.trim().length < 2 || !Object.values(qty).some((v) => Number(v) > 0)} onClick={() => refund(false)}>Refund selected</Button><Button variant="secondary" loading={busy} disabled={reason.trim().length < 2} onClick={() => refund(true)}>Refund everything</Button></div>
            </div>)}
        </div>)}
      <ReceiptModal open={mode === 'receipt'} order={order} business={ent} onClose={() => setMode(null)} />
      {override.modal}
    </Modal>
  );
}
