import { useEffect, useMemo, useRef, useState } from 'react';
import { changeDue } from '../utils/pricing.js';
import { money, toCentsInput } from '../utils/format.js';
import { Button, ErrorText, Modal } from '../ui/index.jsx';

const LABEL = { CASH: 'Cash', CARD: 'Card', UPI: 'UPI', MOBILE_WALLET: 'Wallet', CHECK: 'Check', GIFT_CARD: 'Gift card', HOUSE_ACCOUNT: 'House account', STORE_CREDIT: 'Store credit', LOYALTY: 'Points', EBT_SNAP: 'EBT SNAP', EBT_CASH: 'EBT cash' };

/**
 * Tender screen: one or more tenders (split). Cash may exceed the due amount (change shown); other methods
 * may not. Card/UPI here record the payment taken on the terminal (adapter decides if a gateway is used).
 * The amount box is prefilled with what is still due for the chosen method (editable, selected on focus), so a
 * single-tender payment is one tap: pick the method → Add.
 */
export function PaymentModal({ open, dueCents, currency, methods, onClose, onPay, busy, error, limits = {} }) {
  const [tenders, setTenders] = useState([]);
  const [method, setMethod] = useState('CASH');
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const paid = tenders.reduce((a, t) => a + t.amountCents, 0);
  const remaining = Math.max(0, dueCents - paid);
  const cashIn = tenders.filter((t) => t.method === 'CASH').reduce((a, t) => a + t.amountCents, 0);
  const change = paid > dueCents ? Math.min(changeDue(paid, dueCents), cashIn) : 0;
  const quick = useMemo(() => {
    const r = remaining; const steps = [100, 500, 1000, 2000, 5000, 10000];
    return [...new Set([r, ...steps.map((s) => Math.ceil(r / s) * s)])].filter((v) => v >= r).slice(0, 5);
  }, [remaining]);
  // Tenders that can pay only part of the bill (EBT SNAP: SNAP-eligible items only).
  const capLeft = (m) => (limits[m] === undefined ? Infinity : Math.max(0, limits[m] - tenders.filter((t) => t.method === m).reduce((a, t) => a + t.amountCents, 0)));
  const [capErr, setCapErr] = useState(null);
  const suggested = Math.min(remaining, capLeft(method));
  const amountRef = useRef(null);
  // Prefill: when the method, the amount still due or the dialog changes, the box shows what is left to pay.
  useEffect(() => {
    if (!open) return;
    setAmount(suggested > 0 && Number.isFinite(suggested) ? (suggested / 100).toFixed(2) : '');
    requestAnimationFrame(() => amountRef.current?.select());
  }, [open, method, suggested]);
  const add = (m = method, cents = amount ? toCentsInput(amount) : Math.min(remaining, capLeft(m))) => {
    setCapErr(null);
    if (cents > capLeft(m)) { setCapErr(`${LABEL[m] || m} can pay at most ${money(capLeft(m), currency)} on this bill.`); return; }
    if (!cents) return;
    setTenders([...tenders, { method: m, amountCents: cents, reference: ref || undefined }]); setAmount(''); setRef('');
  };
  const overNonCash = paid - cashIn > dueCents;
  const reset = () => { setTenders([]); setAmount(''); };
  return (
    <Modal open={open} wide title={`Payment · ${money(dueCents, currency)}`} onClose={() => { reset(); onClose(); }}
      footer={<><Button variant="secondary" onClick={reset}>Clear</Button><Button size="lg" loading={busy} disabled={paid < dueCents || overNonCash} onClick={() => onPay(tenders, change)}>Complete sale{change ? ` · change ${money(change, currency)}` : ''}</Button></>}>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 grid grid-cols-3 gap-2">{methods.map((m) => <button key={m} onClick={() => setMethod(m)} className={`rounded-xl border px-2 py-3 text-sm font-medium ${method === m ? 'border-[var(--brand)] bg-[var(--brand)] text-white' : 'bg-white dark:bg-[#151918] hover:bg-slate-50 dark:hover:bg-white/5'}`}>{LABEL[m] || m}</button>)}</div>
          <label className="block text-sm"><span className="mb-1 block font-medium">Amount</span>
            <input ref={amountRef} autoFocus inputMode="decimal" aria-label="Amount" onFocus={(e) => e.target.select()} className="w-full rounded-xl border px-3 py-3 text-right text-2xl tabular-nums" placeholder={(suggested / 100).toFixed(2)} value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          </label>
          {['GIFT_CARD', 'CHECK', 'CARD'].includes(method) && <input className="mt-2 w-full rounded-xl border px-3 py-2 text-sm" placeholder={method === 'GIFT_CARD' ? 'Gift card code' : 'Reference / last 4'} value={ref} onChange={(e) => setRef(e.target.value)} />}
          {method === 'CASH' && <div className="mt-2 flex flex-wrap gap-2">{quick.map((q) => <button key={q} className="rounded-lg border px-3 py-1.5 text-sm tabular-nums hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => add('CASH', q)}>{money(q, currency)}</button>)}</div>}
          {limits[method] !== undefined && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{method === 'EBT_SNAP' ? 'SNAP-eligible items' : 'Can pay'}: {money(capLeft(method), currency)}</p>}
          {capErr && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">{capErr}</p>}
          <Button className="mt-3 w-full" variant="secondary" onClick={() => add()}>Add {LABEL[method] || method}</Button>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] p-3">
          <ul className="space-y-1 text-sm">{tenders.map((t, i) => <li key={i} className="flex justify-between"><span>{LABEL[t.method] || t.method}{t.reference ? ` · ${t.reference}` : ''}</span><span className="tabular-nums">{money(t.amountCents, currency)} <button aria-label="Remove tender" className="ml-1 text-slate-400" onClick={() => setTenders(tenders.filter((_, j) => j !== i))}>×</button></span></li>)}</ul>
          <dl className="mt-3 space-y-1 border-t pt-2 text-sm">
            <div className="flex justify-between"><dt>Due</dt><dd className="tabular-nums">{money(dueCents, currency)}</dd></div>
            <div className="flex justify-between"><dt>Paid</dt><dd className="tabular-nums">{money(paid, currency)}</dd></div>
            <div className="flex justify-between text-lg font-semibold"><dt>{remaining ? 'Remaining' : 'Change'}</dt><dd className="tabular-nums">{money(remaining || change, currency)}</dd></div>
          </dl>
          {overNonCash && <p className="mt-2 text-xs text-red-600 dark:text-red-400">Only cash can be more than the amount due.</p>}
          <ErrorText error={error} />
        </div>
      </div>
    </Modal>
  );
}
