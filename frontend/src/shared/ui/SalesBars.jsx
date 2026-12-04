import { useState } from 'react';
import { money } from '../utils/format.js';

/** Single-hue bar chart of net sales per bucket, with hover tooltip and a table view (accessible fallback). */
export function SalesBars({ rows, currency, label = 'Net sales by day, last 7 days', empty = 'No sales in the last 7 days.', tickFormat, valueKey = 'netCents', format, countLabel = 'orders' }) {
  const [hover, setHover] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const fmt = format || ((v) => money(v, currency));
  if (!rows?.length) return <p className="text-sm text-slate-500 dark:text-slate-400">{empty}</p>;
  const max = Math.max(...rows.map((r) => r[valueKey]), 1);
  return (
    <div>
      <div className="mb-2 flex justify-end"><button className="text-xs text-slate-500 dark:text-slate-400 underline" onClick={() => setAsTable(!asTable)}>{asTable ? 'Show chart' : 'Show table'}</button></div>
      {asTable ? (
        <table className="w-full text-sm"><tbody>{rows.map((r) => <tr key={r.bucket} className="border-b last:border-0"><td className="py-1">{r.bucket.slice(0, 10)}</td><td className="py-1 text-right tabular-nums">{fmt(r[valueKey])}</td>{countLabel && <td className="py-1 text-right tabular-nums text-slate-500 dark:text-slate-400">{r.orders} {countLabel}</td>}</tr>)}</tbody></table>
      ) : (
        <div className="relative">
          <div className="flex h-40 items-end gap-1 sm:gap-3 border-b border-slate-200 dark:border-white/10" role="img" aria-label={label}>
            {rows.map((r) => (
              <div key={r.bucket} className="flex h-full flex-1 items-end justify-center" onMouseEnter={() => setHover(r)} onMouseLeave={() => setHover(null)}>
                <div className="w-full max-w-8 rounded-t bg-[var(--brand)]" style={{ height: `${Math.max(2, (r[valueKey] / max) * 100)}%`, opacity: hover && hover !== r ? 0.55 : 1 }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-1 sm:gap-3 text-xs text-slate-500 dark:text-slate-400">{rows.map((r) => <div key={r.bucket} className="flex-1 text-center">{tickFormat ? tickFormat(r.bucket) : new Date(r.bucket).toLocaleDateString(undefined, { weekday: 'short' })}</div>)}</div>
          {hover && <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-lg bg-slate-900 dark:bg-slate-700 px-2 py-1 text-xs text-white">{hover.bucket.slice(0, 10)} · {fmt(hover[valueKey])}{countLabel ? ` · ${hover.orders} ${countLabel}` : ''}</div>}
        </div>
      )}
    </div>
  );
}
