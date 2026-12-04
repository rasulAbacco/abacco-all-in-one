// Local calendar date (the business's day), not the UTC date.
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const todayIso = () => iso(new Date());
export const daysAgoIso = (n) => iso(new Date(Date.now() - n * 86400000));

/** From/to date pickers with quick presets. value = { from, to } (YYYY-MM-DD). */
export function DateRangeBar({ value, onChange }) {
  const presets = [['Today', 0], ['7 days', 6], ['30 days', 29]];
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-sm"><span className="mb-1 block text-slate-600 dark:text-slate-300">From</span><input type="date" className="rounded-xl border px-3 py-2" value={value.from} max={value.to} onChange={(e) => onChange({ ...value, from: e.target.value })} /></label>
      <label className="text-sm"><span className="mb-1 block text-slate-600 dark:text-slate-300">To</span><input type="date" className="rounded-xl border px-3 py-2" value={value.to} min={value.from} onChange={(e) => onChange({ ...value, to: e.target.value })} /></label>
      {presets.map(([label, n]) => <button key={label} type="button" className="rounded-xl border bg-white dark:bg-[#151918] px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => onChange({ from: daysAgoIso(n), to: todayIso() })}>{label}</button>)}
    </div>
  );
}
