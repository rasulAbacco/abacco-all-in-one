import { useState } from 'react';
import { api } from '../api/client.js';
import { useApi } from '../hooks/useApi.js';
import { money } from '../utils/format.js';
import { Input } from '../ui/index.jsx';
import { ScanInput } from './ScanInput.jsx';

/** Pick catalogue items by scanning a barcode or searching by name (till fee items are left out). */
export function ItemPicker({ currency, onPick, scanLabel, autoFocus = true }) {
  const [q, setQ] = useState('');
  const found = useApi(() => (q.trim().length >= 2 ? api.get('/catalog/products', { query: { q: q.trim(), limit: 8 } }).then((r) => r.data.filter((p) => !p.attributes?.role)) : Promise.resolve([])), [q]);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <ScanInput label={scanLabel} autoFocus={autoFocus} onFound={(hit) => { onPick(hit.product, hit.quantity); return true; }} />
      <div>
        <Input label="Or search by name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
        {(found.data || []).length > 0 && <div className="mt-1 flex flex-wrap gap-1">{found.data.map((p) => <button key={p.id} type="button" className="rounded-lg border px-2 py-1 text-left text-sm hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => { onPick(p, 1); setQ(''); }}>{p.name} <span className="text-slate-500 dark:text-slate-400">{money(p.priceCents, currency)}</span></button>)}</div>}
      </div>
    </div>
  );
}
