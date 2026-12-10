import { Icon } from '../../../../../shared/ui/icons.jsx';

/** Strip above the menu while a happy hour is on: which ones, the deal and when it ends. */
export function HappyHourBanner({ live = [] }) {
  if (!live.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-950" role="status" aria-label="Happy hour">
      <span className="inline-flex items-center gap-1 uppercase tracking-wide"><Icon name="sparkles" className="h-4 w-4" />Happy hour</span>
      {live.map((r) => <span key={r.id} className="rounded bg-white/50 px-1.5 py-0.5">{r.name}: {r.label.split(' · ')[0]} until {r.endTime}</span>)}
    </div>
  );
}
