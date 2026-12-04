import { useAllDay } from "../hooks/useKitchen.js";

/** "All day" counts: how many of each dish are still to cook (helps batch cooking). */
export function AllDayPanel({ stationId }) {
  const q = useAllDay({ stationId });
  const rows = q.data || [];
  const total = rows.reduce((n, r) => n + Number(r.quantity || 0), 0);
  return (
    <aside
      className="self-start rounded-lg bg-white p-2.5 shadow-sm lg:sticky lg:top-2 dark:bg-slate-800/80 dark:shadow-none"
      aria-label="All day counts"
    >
      <div className="mb-1.5 flex items-center justify-between px-1">
        <h2 className="text-sm font-bold">All day</h2>
        {rows.length > 0 && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-700 dark:text-slate-300">
            {total} to cook
          </span>
        )}
      </div>
      <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-700/50">
        {rows.map((r) => (
          <li
            key={`${r.name}${r.modifiers.join()}`}
            className="flex items-center justify-between gap-2 px-1 py-1.5"
          >
            <span className="min-w-0 leading-tight">
              <span className="font-medium">{r.name}</span>
              {r.modifiers.length > 0 && (
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  + {r.modifiers.join(", ")}
                </span>
              )}
            </span>
            <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-100 px-1.5 font-mono text-sm font-bold text-amber-700 dark:bg-slate-900 dark:text-amber-300">
              {r.quantity}
            </span>
          </li>
        ))}
        {q.data && !rows.length && (
          <li className="px-1 py-2 text-slate-500 dark:text-slate-400">Nothing waiting.</li>
        )}
      </ul>
    </aside>
  );
}
