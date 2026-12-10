import { Link } from 'react-router-dom';
import { usePickupBoard } from '../hooks/usePickup.js';

/**
 * Under a POS (counter, restaurant takeaway, bar): today's order numbers being made and ready to collect, with links
 * to the staff pickup counter and the customer screen (TV). Shown only on platforms that have the pickup screen.
 */
export function PickupStrip() {
  const q = usePickupBoard();
  const b = q.data || { preparing: [], ready: [] };
  const chip = (o, ready) => <span key={o.orderId} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${ready ? 'bg-emerald-500 text-white' : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'}`}>#{o.callNumber}{o.name ? ` ${o.name}` : ''}</span>;
  const link = 'shrink-0 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5';
  return (
    <div className="flex min-h-10 shrink-0 items-center gap-2 overflow-x-auto border-t border-slate-200 bg-white px-3 py-1.5 dark:border-white/10 dark:bg-[#151918]" aria-label="Pickup queue" data-testid="pickup-strip">
      <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-400">Ready</span>
      {b.ready.map((o) => chip(o, true))}{!b.ready.length && <span className="text-xs text-slate-400">—</span>}
      <span className="ml-3 shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-400">Making</span>
      {b.preparing.map((o) => chip(o, false))}{!b.preparing.length && <span className="text-xs text-slate-400">—</span>}
      <Link to="/pickup/counter" className={`ml-auto ${link}`}>Pickup counter</Link>
      <a href="/pickup" target="_blank" rel="noreferrer" className={link}>Customer screen ↗</a>
    </div>
  );
}
