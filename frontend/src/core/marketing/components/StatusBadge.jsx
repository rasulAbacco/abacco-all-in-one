import { STATUS_LABEL } from '../data/platforms.js';

const TONES = {
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/30',
  'in-development': 'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-200 dark:ring-amber-400/30',
  'coming-soon': 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-white/5 dark:text-slate-300 dark:ring-white/15',
};

export function StatusBadge({ status, className = '' }) {
  return (
    <span data-status={status} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap font-semibold tracking-wide ring-1 ring-inset ${TONES[status] || TONES['coming-soon']} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${status === 'live' ? 'mk-pulse bg-emerald-500' : status === 'in-development' ? 'bg-amber-500' : 'bg-slate-400'}`} />
      {STATUS_LABEL[status] || 'Coming soon'}
    </span>
  );
}
