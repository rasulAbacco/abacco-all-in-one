import { useState } from 'react';
import { money, toCentsInput } from '../../../shared/utils/format.js';
import { Button, ErrorText, Input, Modal, Select } from '../../../shared/ui/index.jsx';

/**
 * Post to a customer's account. House account: take a payment (cash goes in the drawer) or charge an amount.
 * Loyalty: add or remove points with a reason.
 */
export function LedgerModal({ kind, customer, currency, onClose, onSave }) {
  const house = kind === 'house';
  const [f, setF] = useState({ type: house ? 'payment' : 'adjust', amount: '', method: 'CASH', note: house ? 'Payment on account' : '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const amount = house ? toCentsInput(f.amount) : Math.trunc(Number(f.amount));
  const ok = house ? amount > 0 : Number.isFinite(amount) && amount !== 0;
  const save = async () => {
    setBusy(true); setError(null);
    try { await onSave({ ledger: kind, type: f.type, amount: Math.abs(amount) * (!house && amount < 0 ? -1 : 1), note: f.note.trim(), ...(house && f.type === 'payment' ? { method: f.method } : {}) }); } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <Modal open title={house ? `House account: ${customer.name}` : `Loyalty points: ${customer.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!ok || f.note.trim().length < 2} onClick={save}>{house ? (f.type === 'payment' ? 'Take payment' : 'Charge account') : 'Save points'}</Button></>}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{house ? <>Owes <strong>{money(customer.houseBalanceCents, currency)}</strong>{Number(customer.creditLimitCents) > 0 ? ` (limit ${money(customer.creditLimitCents, currency)})` : ''}.</> : <>Has <strong>{Number(customer.loyaltyPoints)}</strong> points.</>}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {house && <Select label="What" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, note: e.target.value === 'payment' ? 'Payment on account' : '' })} options={[{ value: 'payment', label: 'Payment received' }, { value: 'charge', label: 'Charge to account' }]} />}
        <Input label={house ? 'Amount' : 'Points (minus to remove)'} inputMode={house ? 'decimal' : 'numeric'} value={f.amount} onChange={set('amount')} placeholder={house ? '0.00' : 'e.g. 50 or -20'} />
        {house && f.type === 'payment' && <Select label="Paid by" value={f.method} onChange={set('method')} options={[{ value: 'CASH', label: 'Cash (goes in the drawer)' }, { value: 'CARD', label: 'Card' }, { value: 'CHECK', label: 'Check' }, { value: 'BANK', label: 'Bank transfer' }]} />}
        <div className="sm:col-span-2"><Input label="Reason" value={f.note} onChange={set('note')} placeholder={house ? '' : 'e.g. Goodwill for late delivery'} /></div>
      </div>
      <ErrorText error={error} />
    </Modal>
  );
}
