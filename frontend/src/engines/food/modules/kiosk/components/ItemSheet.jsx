import { useEffect, useMemo, useState } from 'react';
import { LuX } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { missingChoices, offersFor, unitPrice } from '../utils/cart.js';
import { ItemImage, OfferBadge, Stepper } from './parts.jsx';

/**
 * Item detail: photo, description, what a combo includes, allergens, size, options (with the group's min / max),
 * quantity and a note. "Add" stays disabled until every required choice is made, and says which one is missing.
 * `layout="kiosk"` is a large centred panel; `layout="phone"` slides up from the bottom.
 */
export function ItemSheet({ product, offers, currency, onAdd, onClose, layout = 'phone' }) {
  const [variantId, setVariantId] = useState(product.variants[0]?.id || null);
  const [picked, setPicked] = useState(() => product.modifierGroups.flatMap((g) => (g.minSelect === 1 && g.maxSelect === 1 && g.modifiers.length === 1 ? [g.modifiers[0].id] : [])));
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const price = unitPrice(product, variantId, picked);
  const missing = missingChoices(product, picked);
  const deals = useMemo(() => offersFor(product, offers), [product, offers]);
  const toggle = (g, m) => setPicked((cur) => {
    const inGroup = cur.filter((id) => g.modifiers.some((x) => x.id === id));
    if (cur.includes(m.id)) return cur.filter((id) => id !== m.id);
    if (g.maxSelect === 1) return [...cur.filter((id) => !inGroup.includes(id)), m.id];
    if (inGroup.length >= g.maxSelect) return cur;
    return [...cur, m.id];
  });
  const kiosk = layout === 'kiosk';
  const big = kiosk ? 'text-lg' : 'text-base';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={product.name} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`ko-sheet flex max-h-[92vh] w-full flex-col overflow-hidden bg-white shadow-2xl dark:bg-[#181b22] dark:text-slate-100 ${kiosk ? 'max-w-3xl rounded-3xl' : 'max-w-lg rounded-t-3xl sm:rounded-3xl'}`}>
        <div className="relative">
          <ItemImage product={product} className={`w-full ${kiosk ? 'h-72' : 'h-52'}`} />
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-white/90 text-slate-800 shadow"><LuX className="h-6 w-6" /></button>
          {deals.length > 0 && <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">{deals.map((d) => <OfferBadge key={d.id}>{d.label}</OfferBadge>)}</div>}
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4 pt-4">
          <h2 className={`${kiosk ? 'text-3xl' : 'text-2xl'} font-black text-slate-900 dark:text-white`}>{product.name}</h2>
          {product.description && <p className={`mt-1 ${big} text-slate-600 dark:text-slate-400`}>{product.description}</p>}
          {product.includes.length > 0 && (
            <div className="mt-3 rounded-2xl bg-[var(--accent-soft)] p-3">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">This combo includes</p>
              <ul className={`mt-1 ${big} text-slate-700 dark:text-slate-300`}>{product.includes.map((i) => <li key={i.name}>{i.quantity !== 1 ? `${i.quantity} × ` : ''}{i.name}</li>)}</ul>
            </div>
          )}
          {product.allergens.length > 0 && <p className="mt-3 text-sm text-amber-700"><span className="font-semibold">Contains:</span> {product.allergens.join(', ')}</p>}

          {product.variants.length > 0 && (
            <fieldset className="mt-5">
              <legend className={`${big} font-bold text-slate-900 dark:text-white`}>Choose a size</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {product.variants.map((v) => (
                  <button type="button" key={v.id} aria-pressed={variantId === v.id} onClick={() => setVariantId(v.id)} className={`rounded-2xl border-2 px-3 py-3 text-left ${variantId === v.id ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-slate-200 dark:border-white/15'}`}>
                    <span className={`block ${big} font-semibold`}>{v.name}</span><span className="text-sm text-slate-600 dark:text-slate-400">{money(v.priceCents, currency)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {product.modifierGroups.map((g) => {
            const count = g.modifiers.filter((m) => picked.includes(m.id)).length;
            const rule = g.minSelect > 0 ? (g.minSelect === g.maxSelect ? `Choose ${g.minSelect}` : `Choose ${g.minSelect}–${g.maxSelect}`) : `Optional · up to ${g.maxSelect}`;
            return (
              <fieldset key={g.id} className="mt-5">
                <legend className="flex w-full items-baseline justify-between">
                  <span className={`${big} font-bold text-slate-900 dark:text-white`}>{g.name}</span>
                  <span className={`text-xs font-semibold ${g.minSelect > count ? 'text-rose-600' : 'text-slate-500'}`}>{rule}</span>
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {g.modifiers.map((m) => {
                    const on = picked.includes(m.id);
                    return (
                      <button type="button" key={m.id} aria-pressed={on} onClick={() => toggle(g, m)} className={`flex items-center justify-between rounded-2xl border-2 px-3 py-3 text-left ${on ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-slate-200 dark:border-white/15'}`}>
                        <span className={`${big} font-medium`}>{m.name}</span>
                        <span className="text-sm text-slate-600 dark:text-slate-400">{m.priceCents ? `+${money(m.priceCents, currency)}` : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          <label className="mt-5 block">
            <span className={`${big} font-bold text-slate-900 dark:text-white`}>Anything we should know?</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 140))} placeholder="e.g. no onions" className={`mt-2 w-full rounded-2xl border-2 border-slate-200 bg-transparent px-4 py-3 dark:border-white/15 ${big} focus:border-[var(--accent)] focus:outline-none`} />
          </label>
        </div>
        <div className="flex items-center gap-3 border-t border-slate-100 bg-white px-5 py-4 dark:border-white/10 dark:bg-[#181b22]">
          <Stepper value={qty} min={1} onChange={setQty} size={kiosk ? 'lg' : 'md'} />
          <button
            type="button" disabled={missing.length > 0}
            onClick={() => onAdd(product, { variantId, modifierIds: picked, quantity: qty, notes: notes.trim() })}
            className={`flex-1 rounded-2xl bg-[var(--accent)] px-4 ${kiosk ? 'py-5 text-2xl' : 'py-4 text-lg'} font-black text-white shadow-lg active:scale-[0.99] disabled:bg-slate-300 dark:disabled:bg-white/15`}
          >
            {missing.length ? `Choose ${missing[0].name.toLowerCase()}` : `Add · ${money((price.unitPriceCents + price.modifiersCents) * qty, currency)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
