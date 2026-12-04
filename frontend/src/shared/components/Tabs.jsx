/** Simple accessible tab bar. `tabs` = [{ key, label, badge?, disabled? }]. */
export function Tabs({ tabs, value, onChange, className = '' }) {
  return (
    <div role="tablist" className={`mb-4 flex flex-wrap gap-1 border-b ${className}`}>
      {tabs.map((t) => (
        <button type="button" key={t.key} role="tab" aria-selected={value === t.key} disabled={t.disabled} onClick={() => onChange(t.key)}
          className={`-mb-px rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium ${value === t.key ? 'border-[var(--brand)] text-slate-900 dark:text-slate-100' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'} disabled:opacity-40`}>
          {t.label}{t.badge ? <span className="ml-1 rounded-full bg-slate-200 dark:bg-white/10 px-1.5 text-xs">{t.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}
