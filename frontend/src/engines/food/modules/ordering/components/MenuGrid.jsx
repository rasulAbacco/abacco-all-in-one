import { useMemo, useRef, useState } from 'react';
import { money } from '../../../../../shared/utils/format.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { Thumb } from '../../../../../shared/components/ImageField.jsx';

/** Diet colour bar on the item card: veg green, egg amber, non-veg red, unknown neutral. */
export function dietTone(p) {
  const a = p.attributes || {};
  if (a.egg) return 'bg-amber-500';
  if (a.veg === true) return 'bg-green-600';
  if (a.veg === false) return 'bg-red-600';
  return 'bg-slate-300 dark:bg-slate-600';
}

/** Exact short-code / SKU match for the code box (case-insensitive). */
export function findByCode(products, code) {
  const c = code.trim().toUpperCase();
  if (!c) return null;
  return products.find((p) => [p.shortCode, p.sku, p.barcode].some((x) => x && String(x).toUpperCase() === c)) || null;
}

/**
 * Menu browser: category rail on the left (daypart-aware), search and short-code entry, then compact item cards
 * with a veg / non-veg bar, price and code. 86'd items are dimmed; limited items show what is left.
 */
export function MenuGrid({ products, categories, availability, currency, onPick }) {
  const [catId, setCatId] = useState(null);
  const [q, setQ] = useState('');
  const [code, setCode] = useState('');
  const [codeMiss, setCodeMiss] = useState(false);
  const codeRef = useRef(null);
  const hidden = useMemo(() => new Set(availability?.hiddenCategoryIds || []), [availability]);
  const limits = new Map((availability?.limits || []).map((l) => [l.productId, l.remaining]));
  const cats = categories.filter((c) => !hidden.has(c.id) && products.some((p) => p.categoryId === c.id));
  const list = useMemo(() => products.filter((p) => !hidden.has(p.categoryId) && (!catId || p.categoryId === catId) && (!q || `${p.name} ${p.shortCode || ''}`.toLowerCase().includes(q.toLowerCase()))), [products, catId, q, hidden]);
  const isOut = (p) => p.isAvailable === false || limits.get(p.id) === 0;
  const submitCode = (e) => {
    e.preventDefault();
    const p = findByCode(products, code);
    if (p && !isOut(p) && !hidden.has(p.categoryId)) { onPick(p); setCode(''); setCodeMiss(false); } else setCodeMiss(true);
    codeRef.current?.focus();
  };
  const rail = (active) => `block w-full truncate border-l-2 px-3 py-2 text-left text-[13px] ${active ? 'border-[var(--brand)] bg-[var(--brand)]/10 font-semibold text-[var(--brand)]' : 'border-transparent text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5'}`;
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <nav aria-label="Menu categories" className="w-44 shrink-0 overflow-y-auto border-r border-slate-200 bg-white py-1 dark:border-white/10 dark:bg-[#131716]">
        <button type="button" aria-pressed={!catId} className={rail(!catId)} onClick={() => setCatId(null)}>All items</button>
        {cats.map((c) => <button type="button" key={c.id} aria-pressed={catId === c.id} className={`${rail(catId === c.id)} ${c.imageUrl ? 'flex items-center gap-2' : ''}`} onClick={() => setCatId(c.id)}>{c.imageUrl && <Thumb url={c.imageUrl} name={c.name} size="h-6 w-6" className="rounded" />}<span className="truncate">{c.name}</span></button>)}
        {availability?.openMenus?.length > 0 && <p className="px-3 pt-3 text-[11px] text-slate-400">Menu: {availability.openMenus.join(', ')}</p>}
      </nav>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#131716]">
          <label className="relative min-w-0 flex-1">
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input aria-label="Search menu" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-sm outline-none focus:border-[var(--brand)] focus:bg-white dark:border-white/10 dark:bg-white/5 dark:focus:bg-white/10" placeholder="Search item" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <form onSubmit={submitCode} className="relative w-36 shrink-0">
            <Icon name="hash" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input ref={codeRef} aria-label="Short code" aria-invalid={codeMiss} className={`h-9 w-full rounded-lg border bg-slate-50 pl-8 pr-2 font-mono text-sm uppercase outline-none placeholder:font-sans placeholder:normal-case focus:bg-white dark:bg-white/5 dark:focus:bg-white/10 ${codeMiss ? 'border-red-400' : 'border-slate-200 focus:border-[var(--brand)] dark:border-white/10'}`} placeholder="Short code" value={code} onChange={(e) => { setCode(e.target.value); setCodeMiss(false); }} />
          </form>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-1.5" data-testid="menu-items">
            {list.map((p) => {
              const left = limits.get(p.id);
              const out = isOut(p);
              return (
                <button type="button" key={p.id} disabled={out} onClick={() => onPick(p)} title={[p.name, p.attributes?.calories && `${p.attributes.calories} kcal`, ...(p.attributes?.dietTags || [])].filter(Boolean).join(' · ')}
                  className={`group relative flex h-[66px] flex-col overflow-hidden rounded-md border border-slate-200 bg-white py-1.5 pl-3 pr-2 text-left shadow-[0_1px_0_rgba(15,23,42,0.04)] transition hover:border-[var(--brand)] hover:shadow active:scale-[0.98] dark:border-white/10 dark:bg-[#1a1f1d] dark:hover:border-[var(--brand)] ${out ? 'cursor-not-allowed opacity-45' : ''}`}>
                  <span className={`absolute inset-y-0 left-0 w-[3px] ${dietTone(p)}`} aria-hidden />
                  <span className="flex min-h-0 flex-1 gap-2">
                    {p.imageUrl && <Thumb url={p.imageUrl} name={p.name} size="h-[50px] w-[50px]" className="rounded" />}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="line-clamp-2 text-[12.5px] font-semibold leading-tight text-slate-800 dark:text-slate-100">{p.name}</span>
                      <span className="mt-auto flex items-end justify-between gap-1">
                        <span className="text-[12px] font-bold tabular-nums text-[var(--brand)]">{money(p.priceCents, currency)}</span>
                        <span className="truncate font-mono text-[9.5px] text-slate-400">{p.shortCode || ''}{p.modifierGroups?.length ? ' +' : ''}</span>
                      </span>
                    </span>
                  </span>
                  {out && <span className="absolute right-1 top-1 rounded bg-red-600 px-1 text-[9px] font-bold uppercase text-white">86</span>}
                  {!out && left !== undefined && left <= 10 && <span className="absolute right-1 top-1 rounded bg-amber-500 px-1 text-[9px] font-bold text-white">{left} left</span>}
                </button>
              );
            })}
            {!list.length && <p className="col-span-full p-6 text-center text-sm text-slate-500 dark:text-slate-400">No items here.</p>}
          </div>
        </div>
      </main>
    </div>
  );
}
