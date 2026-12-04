/** Small building blocks of the menu card screen: veg mark, switch, pill and icon button. */
const cx = (...c) => c.filter(Boolean).join(' ');

const MARK = {
  veg: { label: 'Veg', box: 'border-emerald-600', dot: 'bg-emerald-600 rounded-full' },
  non_veg: { label: 'Non-veg', box: 'border-red-600', dot: 'bg-red-600 rounded-full' },
  egg: { label: 'Egg', box: 'border-amber-500', dot: 'bg-amber-500 rounded-full' },
};

/** The square veg / non-veg / egg mark printed on Indian menus. */
export function FoodTypeMark({ type, className }) {
  const m = MARK[type];
  if (!m) return null;
  return (
    <span role="img" aria-label={m.label} title={m.label} className={cx('inline-grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border-[1.5px] bg-white dark:bg-[#151918]', m.box, className)}>
      <span className={cx('h-1.5 w-1.5', m.dot)} />
    </span>
  );
}

export function Switch({ checked, onChange, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cx('relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50', checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-white/15')}>
      <span className={cx('inline-block h-4 w-4 rounded-full bg-white dark:bg-[#151918] shadow transition-transform', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
    </button>
  );
}

const TONES = {
  green: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-600/15',
  red: 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 ring-red-600/15',
  slate: 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 ring-slate-500/10',
  amber: 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 ring-amber-600/20',
};

export function Pill({ tone = 'slate', icon: I, children, title }) {
  return (
    <span title={title} className={cx('inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset', TONES[tone])}>
      {I && <I className="h-3 w-3 shrink-0" aria-hidden />}<span className="truncate">{children}</span>
    </span>
  );
}

export function IconButton({ icon: I, label, tone = 'slate', className, ...props }) {
  const t = { slate: 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-slate-100', red: 'text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400', green: 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10' }[tone];
  return (
    <button type="button" aria-label={label} title={label} className={cx('grid h-8 w-8 place-items-center rounded-lg transition-colors disabled:opacity-40', t, className)} {...props}>
      <I className="h-4 w-4" aria-hidden />
    </button>
  );
}
