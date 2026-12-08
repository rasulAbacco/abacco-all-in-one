import { Spinner } from '../../../../../shared/ui/index.jsx';
import { useUsual } from '../hooks/useCounter.js';

/** "The usual": the customer's favourite drinks (with size and options) and their last order, one tap to add. */
export function UsualPanel({ customerId, onAdd, onAddAll }) {
  const q = useUsual(customerId);
  if (q.isLoading) return <div className="px-1 py-1"><Spinner small /></div>;
  const d = q.data;
  if (!d || (!d.favourites.length && !d.last)) return <p className="px-1 text-xs text-slate-500 dark:text-slate-400">No past orders yet.</p>;
  return (
    <div className="space-y-1" aria-label="The usual">
      <div className="flex flex-wrap gap-1">
        {d.favourites.map((f, i) => (
          <button key={i} type="button" className="max-w-full truncate rounded-full border border-[var(--brand)]/40 bg-[var(--brand)]/10 px-2 py-0.5 text-xs font-medium text-[var(--brand)] hover:bg-[var(--brand)]/20" title={[f.name, ...f.modifiers].join(' + ')} onClick={() => onAdd(f)}>
            ★ {f.name}{f.modifiers.length ? ` + ${f.modifiers.join(', ')}` : ''}
          </button>
        ))}
      </div>
      {d.last?.lines?.length > 0 && <button type="button" className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900 dark:text-slate-300" onClick={() => onAddAll(d.last.lines)}>Repeat last order ({d.last.lines.length} item{d.last.lines.length > 1 ? 's' : ''})</button>}
    </div>
  );
}
