import { useEffect, useRef } from 'react';
import { Icon } from './icons.jsx';

/** Small UI kit. Colours come from CSS variables set per business type (theme in businessTypes config). */
const cx = (...c) => c.filter(Boolean).join(' ');

export function Button({ variant = 'primary', size = 'md', className, loading, children, ...props }) {
  const v = { primary: 'bg-[var(--brand)] text-white hover:brightness-110', secondary: 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 dark:bg-white/5 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10', danger: 'bg-red-600 text-white hover:bg-red-700', ghost: 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10' }[variant];
  const s = { sm: 'px-2.5 py-1.5 text-sm', md: 'px-4 py-2 text-sm', lg: 'px-5 py-3 text-base' }[size];
  return <button className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:opacity-50 disabled:cursor-not-allowed', v, s, className)} disabled={loading || props.disabled} {...props}>{loading ? <Spinner small /> : null}{children}</button>;
}

export function Input({ label, error, className, hint, ...props }) {
  return (
    <label className={cx('block text-sm', className)}>
      {label && <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>}
      <input className={cx('w-full rounded-xl border px-3 py-2 outline-none focus:ring-2 focus:ring-[var(--brand)]', error ? 'border-red-500' : 'border-slate-300 dark:border-white/15')} aria-invalid={!!error} {...props} />
      {hint && !error && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{error}</span>}
    </label>
  );
}

export function Select({ label, options, className, ...props }) {
  return (
    <label className={cx('block text-sm', className)}>
      {label && <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>}
      <select className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] px-3 py-2 outline-none focus:ring-2 focus:ring-[var(--brand)]" {...props}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Card({ title, actions, children, className }) {
  return (
    <section className={cx('rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-4 shadow-sm', className)}>
      {(title || actions) && <header className="mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold text-slate-900 dark:text-slate-100">{title}</h2><div className="flex gap-2">{actions}</div></header>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub }) {
  return <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-4"><div className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div><div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>{sub && <div className="text-xs text-slate-500 dark:text-slate-400">{sub}</div>}</div>;
}

export function Badge({ tone = 'slate', children }) {
  const t = { slate: 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-200', green: 'bg-green-100 dark:bg-green-500/15 text-green-800 dark:text-green-300', amber: 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300', red: 'bg-red-100 dark:bg-red-500/15 text-red-800 dark:text-red-300', blue: 'bg-blue-100 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300', violet: 'bg-violet-100 dark:bg-violet-500/15 text-violet-800 dark:text-violet-300' }[tone];
  return <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', t)}>{children}</span>;
}

export function Spinner({ small }) {
  return <span role="status" aria-label="Loading" className={cx('inline-block animate-spin rounded-full border-2 border-current border-r-transparent', small ? 'h-4 w-4' : 'h-6 w-6')} />;
}

export function Modal({ open, title, onClose, children, footer, wide }) {
  const ref = useRef(null);
  // Latest onClose without re-running the effect: callers often pass an inline function, and re-running would
  // move focus back to the first field on every render (typing in a dialog input would lose focus).
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current?.(); };
    window.addEventListener('keydown', onKey);
    const first = ref.current?.querySelector('.p-5 input:not([type=hidden]),.p-5 select,.p-5 textarea') || ref.current?.querySelector('input,button,select,textarea');
    first?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 text-slate-900 dark:bg-black/60 dark:text-slate-100" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} className={cx('max-h-[92vh] w-full overflow-auto rounded-2xl bg-white dark:bg-[#151918] shadow-xl', wide ? 'max-w-3xl' : 'max-w-md')}>
        <header className="flex items-center justify-between border-b px-5 py-3"><h3 className="font-semibold">{title}</h3><button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-800 dark:hover:text-slate-100" onClick={onClose} aria-label="Close"><Icon name="x" className="h-[18px] w-[18px]" /></button></header>
        <div className="p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function Table({ columns, rows, empty = 'Nothing here yet.', onRowClick, rowKey = 'id' }) {
  if (!rows?.length) return <Empty text={empty} />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-xs uppercase text-slate-500 dark:text-slate-400"><tr>{columns.map((c) => <th key={c.key} className={cx('px-3 py-2 font-medium', (c.right || c.align === 'right') && 'text-right')}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[rowKey]} className={cx('border-b last:border-0', onRowClick && 'cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5')} onClick={onRowClick ? () => onRowClick(r) : undefined}>
              {columns.map((c) => <td key={c.key} className={cx('px-3 py-2', (c.right || c.align === 'right') && 'text-right tabular-nums')}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Empty = ({ text }) => <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-6 text-center text-sm text-slate-500 dark:text-slate-400">{text}</div>;
export const ErrorText = ({ error }) => (error ? <div role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error.message || String(error)}</div> : null);
export function PageHeader({ title, subtitle, actions }) {
  return <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{title}</h1>{subtitle && <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}</div><div className="flex flex-wrap gap-2">{actions}</div></div>;
}
