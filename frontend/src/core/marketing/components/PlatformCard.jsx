import { Link } from 'react-router-dom';
import { STATUS } from '../data/platforms.js';
import { MkIcon } from './MkIcon.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { mk } from './ui.js';

/** One platform: icon, status, tagline, highlights. Only live platforms get a sign-up call to action. */
export function PlatformCard({ platform, compact = false }) {
  const live = platform.status === STATUS.LIVE;
  const soon = platform.status === STATUS.SOON;
  return (
    <article className={`${mk.card} mk-lift group relative flex h-full flex-col ${soon ? 'opacity-80' : ''}`} aria-labelledby={`pf-${platform.slug}`}>
      <div className="flex items-start justify-between gap-3">
        <span className={soon ? 'grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400' : mk.iconTile}><MkIcon name={platform.icon} /></span>
        <StatusBadge status={platform.status} />
      </div>
      <p className="mt-6 text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase dark:text-slate-500">{platform.engineName}</p>
      <h3 id={`pf-${platform.slug}`} className="mt-1 text-lg font-semibold tracking-tight text-[#0B1B3F] dark:text-white">{platform.name}</h3>
      <p className={`${mk.body} mt-2`}>{platform.tagline}</p>
      {!compact && platform.highlights?.length > 0 && (
        <ul className="mt-5 space-y-2">
          {platform.highlights.slice(0, live ? 6 : 3).map((h) => (
            <li key={h} className="flex gap-2.5 text-sm text-slate-600 dark:text-slate-300"><MkIcon name="check" className={`mt-0.5 h-4 w-4 shrink-0 ${soon ? 'text-slate-400' : 'text-[#2F5BEA] dark:text-[#8FB0FF]'}`} />{h}</li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-6">
        {live ? (
          <Link to="/register" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#13307A] transition group-hover:gap-2.5 dark:text-[#9DB6FF]">Start free trial <MkIcon name="arrow" className="h-4 w-4" /></Link>
        ) : (
          soon ? <span className="text-sm text-slate-400 dark:text-slate-500">Not available yet</span> : <Link to="/help#contact" className="text-sm font-medium text-slate-500 hover:text-[#13307A] dark:text-slate-400 dark:hover:text-white">Ask about early access</Link>
        )}
      </div>
    </article>
  );
}
