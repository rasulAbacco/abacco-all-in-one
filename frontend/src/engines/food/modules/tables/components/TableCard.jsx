import { money } from '../../../../../shared/utils/format.js';
import { TABLE_STATUS, seatedTone } from './tableStatus.js';
import { tableShape } from './tableShape.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';

const time = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * One table on the board, drawn in its shape (square, round, rect, booth, bar) with its text centred:
 * status, seated minutes, server, bill total, kitchen state and the next booking.
 * `compact` is the floor-plan size (the parent sets width/height); `textRotation` keeps text upright on a rotated table.
 */
export function TableCard({ table, currency, onClick, selected, style, compact, textRotation = 0 }) {
  const st = TABLE_STATUS[table.status] || TABLE_STATUS.FREE;
  const shape = tableShape(table.shape);
  const o = table.order;
  return (
    <button type="button" onClick={onClick} style={style} data-table={table.name} data-shape={table.shape || 'square'}
      className={`relative flex flex-col items-center justify-center overflow-hidden border-2 text-center text-sm shadow-sm transition hover:shadow ${shape.outline} ${compact ? 'p-1' : `p-3 ${shape.grid}`} ${st.box} ${selected ? 'ring-2 ring-[var(--brand)]' : ''}`}>
      <div className="flex max-w-full flex-col items-center" style={textRotation ? { transform: `rotate(${textRotation}deg)` } : undefined}>
        <div className="flex max-w-full items-center justify-center gap-1.5"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`} aria-hidden /><span className="truncate font-semibold">{table.name}</span></div>
        {o ? (
          <>
            <div className="tabular-nums">{money(o.totalCents, currency)}</div>
            {!compact && <div className="max-w-full truncate text-xs text-slate-600 dark:text-slate-300">{o.guests || '?'} guests · {o.items} items</div>}
            <div className={`max-w-full truncate text-xs ${seatedTone(table.seatedMinutes)}`}>{table.seatedMinutes ?? 0} min{table.serverName && !compact ? ` · ${table.serverName}` : ''}</div>
            {o.readyTickets > 0 && <div className="mt-0.5 rounded bg-green-600 px-1 text-xs font-semibold text-white">{o.readyTickets} ready to serve</div>}
            {o.unsentItems > 0 && !compact && <div className="mt-0.5 rounded bg-amber-500 px-1 text-xs text-white">{o.unsentItems} not sent</div>}
          </>
        ) : (
          <div className="max-w-full truncate text-xs text-slate-500 dark:text-slate-400">{table.capacity} seats · {st.label}</div>
        )}
        {table.nextReservation && !compact && <div className="mt-0.5 flex max-w-full items-center justify-center gap-1 truncate text-xs text-blue-700 dark:text-blue-300"><Icon name="calendar" className="h-3 w-3 shrink-0" />{time(table.nextReservation.reservedFor)} {table.nextReservation.guestName} ({table.nextReservation.partySize})</div>}
      </div>
    </button>
  );
}
