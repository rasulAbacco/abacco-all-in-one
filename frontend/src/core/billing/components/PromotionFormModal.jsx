import { useState } from 'react';
import { api } from '../../../shared/api/client.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { money, toCentsInput } from '../../../shared/utils/format.js';
import { describePromotion } from '../../../shared/utils/promotions.js';
import { Button, ErrorText, Input, Modal, Select } from '../../../shared/ui/index.jsx';
import { ItemPicker } from '../../../shared/components/ItemPicker.jsx';
import { billingApi } from '../api/billing.api.js';

const TYPES = [
  { value: 'TPR', label: 'Sale price (temporary price reduction)' },
  { value: 'BOGO', label: 'Buy X get Y (e.g. buy 1 get 1 free)' },
  { value: 'MIX_MATCH', label: 'Mix & match (e.g. any 3 for $5)' },
  { value: 'MEMBER', label: 'Member price (customer on the bill)' },
];
/** Start of a local day; the end date is inclusive, so the promotion stops at the start of the next day. */
const dayStart = (d, plus = 0) => { if (!d) return null; const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + plus); return x.toISOString(); };
const money2 = /^\d+(\.\d{1,2})?$/;

export function PromotionFormModal({ currency, onClose, onSaved }) {
  const cats = useApi(() => api.get('/catalog/categories').then((r) => r.data), []);
  const [f, setF] = useState({ name: '', type: 'TPR', by: 'price', price: '', percent: '', buyQty: '1', getQty: '1', getPercent: '100', from: '', to: '' });
  const [items, setItems] = useState([]);
  const [catIds, setCatIds] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const add = (p) => setItems((xs) => (xs.some((x) => x.id === p.id) ? xs : [...xs, p]));

  const body = () => {
    const b = { name: f.name.trim(), type: f.type, productIds: items.map((p) => p.id), categoryIds: catIds, startsAt: dayStart(f.from), endsAt: dayStart(f.to, 1) };
    if (f.type === 'TPR' || f.type === 'MEMBER') Object.assign(b, f.by === 'price' ? { priceCents: toCentsInput(f.price), percentOff: null } : { percentOff: Number(f.percent), priceCents: null });
    if (f.type === 'BOGO') Object.assign(b, { buyQty: Number(f.buyQty), getQty: Number(f.getQty), percentOff: Number(f.getPercent) });
    if (f.type === 'MIX_MATCH') Object.assign(b, { buyQty: Number(f.buyQty), priceCents: toCentsInput(f.price) });
    return b;
  };
  const problem = (() => {
    if (f.name.trim().length < 2) return 'Give the promotion a name.';
    if (!items.length && !catIds.length) return 'Add at least one item or category.';
    const priceOk = money2.test(f.price.trim());
    if ((f.type === 'TPR' || f.type === 'MEMBER') && (f.by === 'price' ? !priceOk : !(Number(f.percent) > 0 && Number(f.percent) <= 100))) return f.by === 'price' ? 'Enter the sale price.' : 'Enter a percent between 1 and 100.';
    if (f.type === 'BOGO' && !(Number(f.buyQty) >= 1 && Number(f.getQty) >= 1 && Number(f.getPercent) > 0 && Number(f.getPercent) <= 100)) return 'Enter how many they buy, how many they get, and the discount on those.';
    if (f.type === 'MIX_MATCH' && !(Number(f.buyQty) >= 2 && priceOk)) return 'Enter how many items (2 or more) and the price for them together.';
    if (f.from && f.to && f.to < f.from) return 'The last day is before the first day.';
    return null;
  })();
  const save = async () => {
    setBusy(true); setError(null);
    try { await billingApi.createPromotion(body()); onSaved(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const preview = !problem ? describePromotion(body(), (c) => money(c, currency)) : null;

  return (
    <Modal open wide title="New promotion" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!!problem} onClick={save}>Save promotion</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Name (shows on the receipt)" value={f.name} onChange={set('name')} placeholder="e.g. Cola weekend sale" />
        <Select label="Type" value={f.type} onChange={set('type')} options={TYPES} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {(f.type === 'TPR' || f.type === 'MEMBER') && <>
          <Select label="Discount" value={f.by} onChange={set('by')} options={[{ value: 'price', label: 'New price per item' }, { value: 'percent', label: 'Percent off' }]} />
          {f.by === 'price' ? <Input label="Sale price" inputMode="decimal" value={f.price} onChange={set('price')} placeholder="e.g. 1.99" /> : <Input label="Percent off" inputMode="decimal" value={f.percent} onChange={set('percent')} placeholder="e.g. 20" />}
        </>}
        {f.type === 'BOGO' && <>
          <Input label="Buy" inputMode="numeric" value={f.buyQty} onChange={set('buyQty')} />
          <Input label="Get" inputMode="numeric" value={f.getQty} onChange={set('getQty')} />
          <Input label="% off the ones they get (100 = free)" inputMode="decimal" value={f.getPercent} onChange={set('getPercent')} />
        </>}
        {f.type === 'MIX_MATCH' && <>
          <Input label="Any number of items" inputMode="numeric" value={f.buyQty} onChange={set('buyQty')} placeholder="e.g. 3" />
          <Input label="For (price together)" inputMode="decimal" value={f.price} onChange={set('price')} placeholder="e.g. 5.00" />
        </>}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Input label="First day (optional)" type="date" value={f.from} onChange={set('from')} />
        <Input label="Last day (optional)" type="date" value={f.to} onChange={set('to')} />
      </div>
      <h3 className="mb-1 mt-4 text-sm font-semibold">Items</h3>
      <ItemPicker currency={currency} onPick={add} autoFocus={false} />
      {items.length > 0 && <ul className="mt-2 flex flex-wrap gap-1">{items.map((p) => <li key={p.id} className="rounded-lg bg-slate-100 px-2 py-1 text-sm dark:bg-white/10">{p.name} · {money(p.priceCents, currency)} <button type="button" aria-label={`Remove ${p.name}`} className="ml-1 text-slate-500 dark:text-slate-400" onClick={() => setItems(items.filter((x) => x.id !== p.id))}>×</button></li>)}</ul>}
      {(cats.data || []).length > 0 && <>
        <h3 className="mb-1 mt-4 text-sm font-semibold">Or whole categories</h3>
        <div className="flex flex-wrap gap-2">{cats.data.map((c) => <label key={c.id} className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-sm"><input type="checkbox" checked={catIds.includes(c.id)} onChange={(e) => setCatIds(e.target.checked ? [...catIds, c.id] : catIds.filter((x) => x !== c.id))} />{c.name}</label>)}</div>
      </>}
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300" role="status">{problem || <>Shows as <b>{preview}</b>. Each item takes one sale or member price (the lowest), then the best buy X get Y or mix & match deal.</>}</p>
      <ErrorText error={error} />
    </Modal>
  );
}
