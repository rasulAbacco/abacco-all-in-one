import { stampProgress } from '../utils/stamps.js';

/** Stamp card on the ticket: dots for the card, and how many free drinks the customer can take now. */
export function StampCard({ stamps, required, pendingEarn = 0, rewardOn, onReward, canReward }) {
  const p = stampProgress(stamps, required);
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs dark:border-amber-500/30 dark:bg-amber-500/10" aria-label="Stamp card">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-amber-900 dark:text-amber-200">Stamps</span>
        <span className="flex gap-0.5" aria-label={`${p.onCard} of ${p.required} stamps`}>
          {Array.from({ length: p.required }, (_, i) => <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < p.onCard ? 'bg-amber-600 dark:bg-amber-400' : 'border border-amber-400/70'}`} />)}
        </span>
        <span className="ml-auto text-amber-900/80 dark:text-amber-200/80">{p.rewards ? `${p.rewards} free drink${p.rewards > 1 ? 's' : ''}` : `${p.toNext} to go`}{pendingEarn ? ` · +${pendingEarn} today` : ''}</span>
      </div>
      {p.rewards > 0 && onReward && (
        <button type="button" disabled={!canReward} onClick={onReward} className={`mt-1 w-full rounded-md px-2 py-1 font-semibold ${rewardOn ? 'bg-amber-600 text-white' : 'bg-white text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100 dark:bg-transparent dark:text-amber-200'} disabled:opacity-50`}>
          {rewardOn ? 'Free drink applied (tap a drink to move it)' : 'Use free drink: tap a drink below'}
        </button>
      )}
    </div>
  );
}
