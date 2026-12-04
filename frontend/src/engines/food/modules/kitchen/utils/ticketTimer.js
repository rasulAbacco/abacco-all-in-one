/**
 * Ticket timer colour: green while under `warnPercent` of the station target, amber until the target, red when
 * late. Elapsed time is computed locally from the server's elapsedSeconds plus the time since it was fetched.
 */
export function timerTone(elapsedSeconds, targetSeconds, warnPercent = 75) {
  if (!targetSeconds) return 'green';
  if (elapsedSeconds >= targetSeconds) return 'red';
  if (elapsedSeconds >= (targetSeconds * warnPercent) / 100) return 'amber';
  return 'green';
}

/** Ticket card colours per timer tone: light kitchen theme first, then the dark theme (`dark:`). */
export const TONE_CLASSES = {
  green: 'border-green-500 bg-white shadow-sm dark:bg-slate-800 dark:shadow-none',
  amber: 'border-amber-400 bg-amber-50 dark:bg-amber-950/40',
  red: 'border-red-500 bg-red-50 dark:bg-red-950/50 animate-[pulse_2s_ease-in-out_infinite]',
};

export function formatElapsed(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}
