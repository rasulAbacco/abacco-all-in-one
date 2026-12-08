import { Link } from 'react-router-dom';
import { STATUS } from '../data/platforms.js';
import { MkIcon } from './MkIcon.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { ENGINE_TINT, mk } from './ui.js';

/** One platform. Only live platforms get a sign-up call to action. */
export function PlatformCard({ platform, compact = false }) {
  const live = platform.status === STATUS.LIVE;
  const soon = platform.status === STATUS.SOON;
  const tint = ENGINE_TINT[platform.engine];
  return (
    <article className={`${mk.card} mk-lift group relative flex h-full flex-col`} aria-labelledby={`pf-${platform.slug}`}>
      <div className="flex items-start justify-between gap-3">
        <span className={`grid h-11 w-11 place-items-center rounded-xl text-white shadow-[0_10px_22px_-12px_rgba(0,0,0,.6)] ${soon ? 'opacity-60 grayscale-[.4]' : ''}`} style={{ background: `linear-gradient(145deg, ${tint.from}, ${tint.to})` }}><MkIcon name={platform.icon} /></span>
        <StatusBadge status={platform.status} />
      </div>
      <p className="mt-6 text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">{platform.engineName}</p>
      <h3 id={`pf-${platform.slug}`} className={`${mk.h3} mt-1`}>{platform.name}</h3>
      <p className={`${mk.body} mt-2`}>{platform.tagline}</p>
      {!compact && platform.highlights?.length > 0 && (
        <ul className="mt-5 space-y-2">
          {platform.highlights.slice(0, live ? 6 : 3).map((h) => <li key={h} className="flex gap-2.5 text-sm text-slate-600 dark:text-[#A3ADC2]"><MkIcon name="check" className={mk.check} />{h}</li>)}
        </ul>
      )}
      <div className="mt-auto pt-6">
        {live ? <Link to="/register" className={mk.link}>Start free trial <MkIcon name="arrow" className="h-4 w-4" /></Link>
          : soon ? <span className="text-sm text-slate-400">Not available yet</span>
            : <Link to="/help#contact" className="text-sm font-medium text-slate-500 hover:text-[#13307A] dark:text-slate-400 dark:hover:text-white">Ask about early access</Link>}
      </div>
    </article>
  );
}
