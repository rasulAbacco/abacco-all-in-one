import { useState } from 'react';
import { Button, Modal } from '../../../../../shared/ui/index.jsx';
import { money } from '../../../../../shared/utils/format.js';

/** Size (variant) and add-ons for an item: respects min/max per group (the server checks the same rules). */
export function ModifierModal({ product, currency, onClose, onAdd }) {
  const [chosen, setChosen] = useState({});
  const variants = product.variants || [];
  const [variant, setVariant] = useState(variants[0] || null);
  const groups = product.modifierGroups || [];
  const toggle = (g, m) => setChosen((c) => {
    const cur = c[g.id] || [];
    if (cur.find((x) => x.id === m.id)) return { ...c, [g.id]: cur.filter((x) => x.id !== m.id) };
    const next = g.maxSelect === 1 ? [m] : [...cur, m].slice(0, g.maxSelect || 99);
    return { ...c, [g.id]: next };
  });
  const valid = groups.every((g) => (chosen[g.id]?.length || 0) >= (g.minSelect || 0));
  return (
    <Modal open title={`${product.name}${groups.length ? (product.kind === 'BUNDLE' ? ' · choose' : ' · add-ons') : ''}`} onClose={onClose} footer={<Button disabled={!valid} onClick={() => onAdd(Object.values(chosen).flat(), variant)}>Add to order</Button>}>
      {variants.length > 0 && (
        <fieldset className="mb-3">
          <legend className="mb-1 text-sm font-medium">Size</legend>
          <div className="flex flex-wrap gap-2">{variants.map((v) => <button key={v.id} type="button" aria-pressed={variant?.id === v.id} className={`rounded-xl border px-3 py-2 text-sm ${variant?.id === v.id ? 'bg-[var(--brand)] text-white' : ''}`} onClick={() => setVariant(v)}>{v.name} · {money(v.priceCents, currency)}</button>)}</div>
        </fieldset>
      )}
      {groups.map((g) => (
        <fieldset key={g.id} className="mb-3">
          <legend className="mb-1 text-sm font-medium">{g.name} <span className="text-xs text-slate-500 dark:text-slate-400">{g.minSelect ? `pick ${g.minSelect}${g.maxSelect > g.minSelect ? `–${g.maxSelect}` : ''}` : `optional, up to ${g.maxSelect}`}</span></legend>
          <div className="flex flex-wrap gap-2">{(g.modifiers || []).filter((m) => m.isActive !== false).map((m) => {
            const on = chosen[g.id]?.some((x) => x.id === m.id);
            return <button key={m.id} type="button" className={`rounded-xl border px-3 py-2 text-sm ${on ? 'bg-[var(--brand)] text-white' : ''}`} onClick={() => toggle(g, m)}>{m.name}{Number(m.priceCents) ? ` +${money(m.priceCents, currency)}` : ''}</button>;
          })}</div>
        </fieldset>
      ))}
    </Modal>
  );
}
