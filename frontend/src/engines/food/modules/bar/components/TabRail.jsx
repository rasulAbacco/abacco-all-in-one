import { useState } from 'react';
import { money } from '../../../../../shared/utils/format.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { limitUse, railTabs, since } from '../utils/barTill.js';

const BAR = { green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500' };

/** Open tabs down the left of the bar till: search, a card per tab (total, rounds, last round, limit), pay-now on top. */
export function TabRail({ tabs, loading, selectedId, currency, onSelect, onNew }) {
  const [q, setQ] = useState('');
  const rows = railTabs(tabs, q);
  return (
    <aside className="flex w-[230px] shrink-0 flex-col border-r border-slate-200 bg-white xl:w-[260px] dark:border-white/10 dark:bg-[#151918]" aria-label="Open tabs">
      <div className="space-y-2 border-b border-slate-200 p-2.5 dark:border-white/10">
        <button type="button" onClick={onNew} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--brand)] text-sm font-semibold text-white hover:opacity-90"><Icon name="plus" />Open tab</button>
        <input aria-label="Find a tab" placeholder="Find tab, card ****" className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[var(--brand)] dark:border-white/10 dark:bg-white/5" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="min-h-0 flex-1 space-y-1.5 overflow-auto p-2" aria-label="Tabs">
        <li>
          <button type="button" aria-pressed={!selectedId} onClick={() => onSelect(null)} className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-sm ${!selectedId ? 'border-[var(--brand)] bg-[var(--brand)]/10 font-semibold' : 'border-dashed border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5'}`}>
            <Icon name="cash" className="h-4 w-4" />Pay now (no tab)
          </button>
        </li>
        {rows.map((t) => {
          const lim = limitUse(t.totalCents, t.limitCents);
          const on = t.id === selectedId;
          return (
            <li key={t.id}>
              <button type="button" aria-pressed={on} aria-label={`Tab ${t.name}`} onClick={() => onSelect(t.id)} className={`w-full rounded-xl border px-2.5 py-2 text-left ${on ? 'border-[var(--brand)] bg-[var(--brand)]/10' : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5'} ${t.status === 'HELD' ? 'opacity-70' : ''}`}>
                <div className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.name}</span>
                  <span className="text-sm font-semibold tabular-nums">{money(t.balanceCents, currency)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{t.rounds} round{t.rounds === 1 ? '' : 's'} · {t.items} item{t.items === 1 ? '' : 's'}</span>
                  {t.lastRoundAt && <span>last {since(t.lastRoundAt)}</span>}
                  {t.cardOnFile && <span>card ••{t.cardOnFile}</span>}
                  {t.status === 'HELD' && <span className="rounded bg-slate-200 px-1 font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200">HELD</span>}
                  {t.unsent > 0 && <span className="rounded bg-amber-100 px-1 font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">{t.unsent} not sent</span>}
                </div>
                {lim && (
                  <div className="mt-1.5" title={`${lim.percent}% of the ${money(t.limitCents, currency)} limit`}>
                    <div className="h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-white/10"><div className={`h-full ${BAR[lim.tone]}`} style={{ width: `${Math.min(100, lim.percent)}%` }} /></div>
                  </div>
                )}
              </button>
            </li>
          );
        })}
        {!loading && !rows.length && <li className="px-2 py-6 text-center text-xs text-slate-500 dark:text-slate-400">{q ? 'No tab matches.' : 'No open tabs. Open one for a guest who keeps ordering.'}</li>}
      </ul>
    </aside>
  );
}
