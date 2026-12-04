/** Table status → colours and labels (shared by the board, the editor and the POS strip). */
export const TABLE_STATUS = {
  FREE: { label: 'free', box: 'bg-white dark:bg-[#151918] border-slate-300 dark:border-white/15', dot: 'bg-green-500' },
  OCCUPIED: { label: 'seated', box: 'bg-amber-50 dark:bg-amber-500/10 border-amber-400', dot: 'bg-amber-500' },
  BILL_REQUESTED: { label: 'bill requested', box: 'bg-violet-50 dark:bg-violet-500/10 border-violet-400', dot: 'bg-violet-500' },
  RESERVED: { label: 'reserved', box: 'bg-blue-50 dark:bg-blue-500/10 border-blue-400', dot: 'bg-blue-500' },
  CLEANING: { label: 'cleaning', box: 'bg-slate-100 dark:bg-white/5 border-slate-400', dot: 'bg-slate-500' },
};

/** Seated-time colour: green up to 60 min, amber to 90, red after (turn-time pressure). */
export function seatedTone(minutes) {
  if (minutes === null || minutes === undefined) return 'text-slate-500 dark:text-slate-400';
  if (minutes >= 90) return 'text-red-600 dark:text-red-400 font-semibold';
  if (minutes >= 60) return 'text-amber-600 dark:text-amber-400';
  return 'text-green-700 dark:text-green-300';
}

/**
 * POS table-view state (what the cashier cares about), derived from the table status and its open bill:
 * blank (free), running (bill open, items not all sent), kot (everything sent to the kitchen),
 * printed (guest check printed / bill requested), paid (paid, waiting to be cleared), reserved.
 */
export const POS_TABLE_STATES = {
  blank: { label: 'Blank', dot: 'bg-slate-400', tile: 'border-dashed border-slate-300 bg-white text-slate-500 dark:border-white/15 dark:bg-white/[0.02] dark:text-slate-400' },
  running: { label: 'Running', dot: 'bg-sky-500', tile: 'border-sky-400 bg-sky-50 text-sky-900 dark:border-sky-500/60 dark:bg-sky-500/10 dark:text-sky-200' },
  kot: { label: 'Running KOT', dot: 'bg-amber-500', tile: 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-500/10 dark:text-amber-200' },
  printed: { label: 'Printed', dot: 'bg-emerald-500', tile: 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-500/60 dark:bg-emerald-500/10 dark:text-emerald-200' },
  paid: { label: 'Paid', dot: 'bg-rose-400', tile: 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-400/60 dark:bg-rose-400/10 dark:text-rose-200' },
  reserved: { label: 'Reserved', dot: 'bg-violet-500', tile: 'border-violet-400 bg-violet-50 text-violet-900 dark:border-violet-500/60 dark:bg-violet-500/10 dark:text-violet-200' },
};

export function posTableState(table) {
  const o = table.order;
  if (!o) {
    if (table.status === 'CLEANING') return 'paid';
    if (table.status === 'RESERVED') return 'reserved';
    return 'blank';
  }
  if (o.paidCents > 0 && o.paidCents >= o.totalCents) return 'paid';
  if (table.status === 'BILL_REQUESTED') return 'printed';
  if (!o.items || o.unsentItems > 0) return 'running';
  return 'kot';
}

/** "1h 05m" / "12m" from minutes (seated time on the table tile). */
export function elapsedLabel(minutes) {
  if (minutes === null || minutes === undefined) return '';
  const m = Math.max(0, Math.floor(minutes));
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}
