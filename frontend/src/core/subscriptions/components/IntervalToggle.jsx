/** Monthly / yearly switch for plan prices. */
export function IntervalToggle({ value, onChange }) {
  const opt = (v, label) => (
    <button type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
      className={`rounded-lg px-3 py-1.5 text-sm ${value === v ? 'bg-[var(--brand)] text-white' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'}`}>{label}</button>
  );
  return <div role="radiogroup" aria-label="Billing period" className="inline-flex gap-1 rounded-xl border bg-white dark:bg-[#151918] p-1">{opt('MONTHLY', 'Monthly')}{opt('YEARLY', 'Yearly')}</div>;
}
