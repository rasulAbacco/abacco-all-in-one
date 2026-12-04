import { useState } from 'react';
import { toCentsInput } from '../../../shared/utils/format.js';
import { Button, ErrorText, Input, Modal, Select } from '../../../shared/ui/index.jsx';
import { billingApi } from '../api/billing.api.js';

const dayStart = (d, plus = 0) => { if (!d) return null; const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + plus); return x.toISOString(); };

export function CouponFormModal({ onClose, onSaved }) {
  const [f, setF] = useState({ code: '', name: '', type: 'PERCENT', value: '', minSpend: '', maxUses: '', from: '', to: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: k === 'code' ? e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') : e.target.value }));
  const v = Number(f.value);
  const problem = f.code.length < 3 ? 'The code needs at least 3 letters or digits.' : f.name.trim().length < 2 ? 'Give the coupon a name.'
    : !(v > 0) || (f.type === 'PERCENT' && v > 100) ? (f.type === 'PERCENT' ? 'Enter a percent between 1 and 100.' : 'Enter the amount off.')
      : f.maxUses && !(Number(f.maxUses) >= 1) ? 'Uses must be 1 or more.' : null;
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await billingApi.createCoupon({ code: f.code, name: f.name.trim(), type: f.type, value: f.type === 'PERCENT' ? v : toCentsInput(f.value), minSpendCents: f.minSpend ? toCentsInput(f.minSpend) : 0, maxUses: f.maxUses ? Number(f.maxUses) : null, startsAt: dayStart(f.from), endsAt: dayStart(f.to, 1) });
      onSaved();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open title="New coupon" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!!problem} onClick={save}>Save coupon</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Code (typed or scanned at the till)" value={f.code} onChange={set('code')} placeholder="e.g. SAVE10" />
        <Input label="Name" value={f.name} onChange={set('name')} placeholder="e.g. 10% off newsletter" />
        <Select label="Gives" value={f.type} onChange={set('type')} options={[{ value: 'PERCENT', label: 'Percent off the bill' }, { value: 'FLAT', label: 'Amount off the bill' }]} />
        <Input label={f.type === 'PERCENT' ? 'Percent off' : 'Amount off'} inputMode="decimal" value={f.value} onChange={set('value')} />
        <Input label="Minimum spend (optional)" inputMode="decimal" value={f.minSpend} onChange={set('minSpend')} />
        <Input label="Total uses allowed (optional)" inputMode="numeric" value={f.maxUses} onChange={set('maxUses')} />
        <Input label="First day (optional)" type="date" value={f.from} onChange={set('from')} />
        <Input label="Last day (optional)" type="date" value={f.to} onChange={set('to')} />
      </div>
      {problem && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{problem}</p>}
      <ErrorText error={error} />
    </Modal>
  );
}
