import { useQuery } from '@tanstack/react-query';
import { ErrorText, Modal, Spinner } from '../../../../../shared/ui/index.jsx';
import { kitchenApi } from '../api/kitchen.api.js';

const qtyText = (q, unit) => {
  if (unit === 'kg' && q < 1) return `${Math.round(q * 1000)} g`;
  if (unit === 'l' && q < 1) return `${Math.round(q * 1000)} ml`;
  return `${q} ${unit}`;
};

/** Recipe on screen: ingredients per item (size-specific when the size has its own recipe) and the method. */
export function RecipeModal({ ticket, onClose }) {
  const q = useQuery({ queryKey: ['food', 'kitchen', 'recipes', ticket.id], queryFn: () => kitchenApi.recipes(ticket.id), staleTime: 60_000 });
  return (
    <Modal open wide title={`How to make · ${ticket.number}`} onClose={onClose}>
      {q.isLoading && <Spinner />}
      <ErrorText error={q.error} />
      <div className="grid gap-3 md:grid-cols-2">
        {(q.data || []).map((it) => (
          <section key={it.itemId} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
            <h3 className="font-semibold">{it.name}</h3>
            {it.modifiers?.length > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">+ {it.modifiers.join(', ')}</p>}
            {it.recipe ? (
              <>
                <ul className="mt-2 space-y-0.5 text-sm">{it.recipe.ingredients.map((g, i) => <li key={i} className="flex justify-between gap-2"><span>{g.name}</span><span className="tabular-nums text-slate-600 dark:text-slate-300">{qtyText(g.quantity, g.unit)}</span></li>)}</ul>
                {it.recipe.instructions && <p className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 p-2 text-sm dark:bg-white/5">{it.recipe.instructions}</p>}
                {!it.recipe.sizeSpecific && /\(.+\)$/.test(it.name) && <p className="mt-1 text-[11px] text-slate-500">Base recipe (this size has no recipe of its own).</p>}
              </>
            ) : <p className="mt-2 text-sm text-slate-500">No recipe saved for this item.</p>}
          </section>
        ))}
      </div>
    </Modal>
  );
}
