import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { money } from '../../shared/utils/format.js';
import { Button, ErrorText, Input, Select } from '../../shared/ui/index.jsx';
import { PaymentModal } from '../../shared/pos/PaymentModal.jsx';
import { ReceiptModal } from '../../shared/pos/Receipt.jsx';
import { useManagerOverride } from '../../shared/pos/ManagerOverride.jsx';

const INTERNAL = ['LOYALTY', 'STORE_CREDIT', 'EXCHANGE'];

/**
 * Exchange on a paid sale: pick the items coming back, pick the replacements, and the server returns the old
 * items (restocked), starts a new bill for the replacements and pays it with the return value. A dearer swap
 * leaves a balance to collect here; a cheaper one pays the difference back in cash or as store credit.
 * Amounts shown before saving are estimates; the server prices the new bill (tax, promotions) and decides.
 */
export function ExchangePanel({ order, onDone, onCancel }) {
  const { ent } = useAuth();
  const cur = ent.currency;
  const [ret, setRet] = useState({});
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [diff, setDiff] = useState('CASH');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [modal, setModal] = useState(null); // pay | receipt
  const [receipt, setReceipt] = useState(null);
  const override = useManagerOverride();
  const found = useApi(() => (q.trim().length >= 2 ? api.get('/catalog/products', { query: { q: q.trim(), limit: 8 } }).then((r) => r.data) : Promise.resolve([])), [q]);
  const methodsApi = useApi(() => api.get('/payments/methods').then((r) => r.data).catch(() => []), []);
  const methods = (methodsApi.data || []).filter((m) => m.isActive !== false && !INTERNAL.includes(m.method)).map((m) => m.method);

  const lines = (order.lines || []).filter((l) => l.status === 'ACTIVE' && Number(l.quantity) > Number(l.refundedQty));
  const returnLines = Object.entries(ret).filter(([, v]) => Number(v) > 0).map(([orderLineId, v]) => ({ orderLineId, quantity: Number(v) }));
  const returnEst = returnLines.reduce((a, r) => { const l = lines.find((x) => x.id === r.orderLineId); return a + (l ? Math.round((l.totalCents / Number(l.quantity)) * r.quantity) : 0); }, 0);
  const newEst = items.reduce((a, i) => a + Math.round(i.product.priceCents * i.quantity), 0);
  const add = (p) => { setItems((xs) => (xs.some((x) => x.product.id === p.id) ? xs.map((x) => (x.product.id === p.id ? { ...x, quantity: x.quantity + 1 } : x)) : [...xs, { product: p, quantity: 1 }])); setQ(''); };
  const setQty = (id, n) => setItems((xs) => xs.map((x) => (x.product.id === id ? { ...x, quantity: n } : x)).filter((x) => x.quantity > 0));

  const showReceipt = async (orderId, changeCents = 0) => {
    const full = (await api.get(`/orders/${orderId}`)).data;
    setReceipt({ ...full, changeCents }); setModal('receipt');
  };
  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const r = await override.run((headers) => api.post(`/orders/${order.id}/exchange`, {
        returnLines, newLines: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })), reason, restock, differenceMethod: diff,
      }, { idempotent: true, headers }));
      setResult(r.data);
      onDone?.();
      if (r.data.balanceDueCents > 0) setModal('pay');
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const payBalance = async (tenders, changeCents) => {
    setBusy(true); setError(null);
    try {
      const r = await api.post(`/orders/${result.newOrder.id}/payments`, { payments: tenders.map((t) => ({ method: t.method, amountCents: t.amountCents, reference: t.reference })) }, { idempotent: `pay-${result.newOrder.id}` });
      setResult({ ...result, balanceDueCents: 0, paidCents: tenders.reduce((a, t) => a + t.amountCents, 0) });
      await showReceipt(result.newOrder.id, r.data.changeCents ?? changeCents);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };

  if (result) {
    return (
      <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100">
        <div className="font-semibold">{result.balanceDueCents > 0 ? 'Exchange saved: collect the balance' : 'Exchange complete'}</div>
        <div>Return {result.refund?.number}: {money(result.returnValueCents, cur)} · new bill {result.newOrder?.number}: {money(result.newOrder?.totalCents, cur)}</div>
        {result.balanceDueCents > 0 && <div>Balance to collect: <b>{money(result.balanceDueCents, cur)}</b></div>}
        {result.payoutCents > 0 && result.payoutMethod === 'CASH' && <div>Give back <b>{money(result.payoutCents, cur)}</b> in cash.</div>}
        {result.creditCode && <div>Store credit {money(result.payoutCents, cur)}, code: <span className="font-mono text-base font-semibold">{result.creditCode}</span></div>}
        <ErrorText error={error} />
        <div className="mt-2 flex gap-2">
          {result.balanceDueCents > 0 && <Button onClick={() => setModal('pay')}>Take payment</Button>}
          <Button variant="secondary" onClick={() => showReceipt(result.newOrder.id).catch(setError)}>Print receipt</Button>
        </div>
        <PaymentModal open={modal === 'pay'} dueCents={result.balanceDueCents} currency={cur} methods={methods.length ? methods : ['CASH', 'CARD']} busy={busy} error={error} onClose={() => setModal(null)} onPay={payBalance} />
        <ReceiptModal open={modal === 'receipt'} order={receipt} business={ent} onClose={() => setModal(null)} />
      </div>
    );
  }

  return (
    <div className="rounded-xl border p-3">
      <h3 className="mb-2 font-semibold">Exchange items</h3>
      <p className="mb-1 text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Coming back</p>
      {lines.map((l) => (
        <div key={l.id} className="mb-1 flex items-center gap-2"><span className="flex-1">{l.name} <span className="text-slate-500 dark:text-slate-400">(max {Number(l.quantity) - Number(l.refundedQty)})</span></span>
          <input aria-label={`Return quantity for ${l.name}`} className="w-20 rounded border px-2 py-1 dark:bg-white/5" type="number" min="0" step="any" max={Number(l.quantity) - Number(l.refundedQty)} value={ret[l.id] || ''} onChange={(e) => setRet({ ...ret, [l.id]: e.target.value })} /></div>))}
      <p className="mb-1 mt-3 text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Going out</p>
      <input aria-label="Find replacement product" className="w-full rounded-xl border px-3 py-2 dark:bg-white/5" placeholder="Search a product by name, SKU or barcode" value={q} onChange={(e) => setQ(e.target.value)} />
      {(found.data || []).length > 0 && <div className="mt-1 flex flex-wrap gap-1">{found.data.map((p) => <button key={p.id} type="button" className="rounded-lg border px-2 py-1 text-left hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => add(p)}>{p.name} <span className="text-slate-500 dark:text-slate-400">{money(p.priceCents, cur)}</span></button>)}</div>}
      <ul className="mt-2 space-y-1">{items.map((i) => (
        <li key={i.product.id} className="flex items-center gap-2"><span className="flex-1">{i.product.name}</span>
          <button type="button" aria-label="Less" className="h-7 w-7 rounded-lg border" onClick={() => setQty(i.product.id, i.quantity - 1)}>−</button>
          <span className="w-8 text-center tabular-nums">{i.quantity}</span>
          <button type="button" aria-label="More" className="h-7 w-7 rounded-lg border" onClick={() => setQty(i.product.id, i.quantity + 1)}>+</button>
          <span className="w-20 text-right tabular-nums">{money(Math.round(i.product.priceCents * i.quantity), cur)}</span></li>))}</ul>
      <dl className="mt-3 space-y-0.5 border-t pt-2">
        <div className="flex justify-between"><dt>Coming back (about)</dt><dd className="tabular-nums">{money(returnEst, cur)}</dd></div>
        <div className="flex justify-between"><dt>Going out (before tax)</dt><dd className="tabular-nums">{money(newEst, cur)}</dd></div>
        <div className="flex justify-between font-semibold"><dt>{newEst >= returnEst ? 'Customer pays (about)' : 'Customer gets back (about)'}</dt><dd className="tabular-nums">{money(Math.abs(newEst - returnEst), cur)}</dd></div>
      </dl>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Input label="Reason" aria-label="Exchange reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Select label="Difference back as" value={diff} onChange={(e) => setDiff(e.target.value)} options={[{ value: 'CASH', label: 'cash' }, { value: 'STORE_CREDIT', label: 'store credit' }]} />
        <label className="mt-6 flex items-center gap-2"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} /> Put returned items back in stock</label>
      </div>
      <ErrorText error={error} />
      <div className="mt-2 flex gap-2">
        <Button loading={busy} disabled={reason.trim().length < 2 || !returnLines.length || !items.length} onClick={submit}>Complete exchange</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
      {override.modal}
    </div>
  );
}
