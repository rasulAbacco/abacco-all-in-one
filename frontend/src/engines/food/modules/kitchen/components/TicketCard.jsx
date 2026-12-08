import {
  formatElapsed,
  timerTone,
  TONE_CLASSES,
} from "../utils/ticketTimer.js";

const NEXT = {
  NEW: [
    ["ACCEPTED", "Accept"],
    ["IN_PROGRESS", "Start"],
  ],
  ACCEPTED: [["IN_PROGRESS", "Start"]],
  IN_PROGRESS: [["READY", "Ready"]],
  READY: [["SERVED", "Served"]],
};

const TIMER_PILL = {
  red: "bg-red-500/15 text-red-700 ring-red-500/40 dark:text-red-300",
  amber: "bg-amber-500/15 text-amber-700 ring-amber-500/40 dark:text-amber-300",
  green: "bg-emerald-500/15 text-emerald-700 ring-emerald-500/40 dark:text-emerald-300",
};

const btnBase =
  "rounded px-2 py-0.5 text-[11px] font-semibold leading-5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/50 dark:focus-visible:ring-white/70";
const btnPrimary = `${btnBase} bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200`;
const btnGhost = `${btnBase} border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700`;

/** Compact kitchen ticket: big table/order name, small timer, tight tap-to-ready item rows with inline modifiers. */
export function TicketCard({
  ticket,
  drift,
  warnPercent,
  onStatus,
  onItem,
  onRush,
  onPrint,
  onRecall,
  onRemake,
  onRecipe,
  history,
}) {
  const elapsed = ticket.elapsedSeconds + (history ? 0 : drift);
  const tone = history
    ? "green"
    : timerTone(elapsed, ticket.targetSeconds, warnPercent);
  const items = ticket.items;
  // Counter service (coffee shop): the call number and name lead the ticket ("CALL 27 · Sam" → "#27 Sam").
  const callNote = (Array.isArray(ticket.notes) ? ticket.notes : []).find((n) => String(n).startsWith("CALL "));
  const notes = (Array.isArray(ticket.notes) ? ticket.notes : []).filter((n) => n !== callNote);
  const title = ticket.tableName
    ? `Table ${ticket.tableName}`
    : callNote
      ? `#${callNote.slice(5).replace(" · ", " ")}`
      : `${ticket.orderType.replace("_", " ")}${ticket.orderNumber ? ` · ${ticket.orderNumber}` : ""}`;
  const isRush = ticket.priority === "RUSH";

  return (
    <article
      className={`rounded-md border-l-4 px-2 py-1.5 ${history ? "border-slate-400 bg-white/70 opacity-80 dark:border-slate-600 dark:bg-slate-800/70" : TONE_CLASSES[tone]} ${isRush ? "ring-1 ring-red-500/60" : ""}`}
      aria-label={`Ticket ${ticket.number}`}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-xl font-extrabold leading-tight tracking-tight">
              {title}
            </h3>
            {isRush && (
              <span className="rounded bg-red-600 px-1 py-px text-[9px] font-bold leading-none text-white">
                RUSH
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-1 text-[10px] leading-tight text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {ticket.orderNumber}
            </span>
            <span>· {ticket.number}</span>
            <span>· R{ticket.round}</span>
            {ticket.course ? <span>· C{ticket.course}</span> : null}
            {ticket.stationName ? <span>· {ticket.stationName}</span> : null}
          </div>
        </div>
        <div
          className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-xs font-bold tabular-nums ring-1 ${TIMER_PILL[tone] || TIMER_PILL.green}`}
        >
          {formatElapsed(elapsed)}
        </div>
      </header>

      <ul className="mt-1">
        {items.map((i) => {
          const cancelled = i.status === "CANCELLED";
          const ready = i.status === "READY";
          return (
            <li key={i.id}>
              <button
                type="button"
                disabled={history || cancelled || !onItem}
                onClick={() => onItem(ticket, i)}
                className={`flex w-full items-start gap-1.5 rounded px-1 py-0.5 text-left transition-colors ${cancelled ? "text-red-600 line-through dark:text-red-300" : ready ? "bg-emerald-100 dark:bg-emerald-900/40" : "hover:bg-slate-100 dark:hover:bg-slate-700/60"}`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-px flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border text-[9px] ${ready ? "border-emerald-400 bg-emerald-400 text-slate-900" : "border-slate-400 dark:border-slate-500"}`}
                >
                  {ready ? "✓" : ""}
                </span>
                <span className="min-w-0 flex-1 text-[13px] leading-snug">
                  <span
                    className={`font-semibold ${ready ? "text-emerald-700 dark:text-emerald-200" : ""}`}
                  >
                    <span className="mr-0.5 text-amber-600 dark:text-amber-300">
                      {Number(i.quantity)}×
                    </span>
                    {i.name}
                  </span>
                  {i.seat ? (
                    <span className="ml-1 rounded bg-slate-200 px-1 text-[9px] dark:bg-slate-600">
                      S{i.seat}
                    </span>
                  ) : null}
                  {i.modifiers?.length > 0 && (
                    <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      + {i.modifiers.join(", ")}
                    </span>
                  )}
                  {i.notes && (
                    <span className="ml-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                      ! {i.notes}
                    </span>
                  )}
                  {i.allergens?.length > 0 && (
                    <span className="ml-1.5 rounded bg-red-600/90 px-1 text-[10px] font-bold text-white">
                      ALLERGY: {i.allergens.join(", ")}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {notes.length > 0 && (
        <p className="mt-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700 dark:bg-slate-700/60 dark:text-slate-200">
          {notes.join(" · ")}
        </p>
      )}

      <footer className="mt-1.5 flex flex-wrap items-center gap-1">
        {!history &&
          (NEXT[ticket.status] || []).map(([s, label]) => [s, s === "SERVED" && ticket.orderType === "DELIVERY" ? "Delivered" : label]).map(([s, label]) => (
            <button
              key={s}
              type="button"
              className={btnPrimary}
              onClick={() => onStatus(ticket, s)}
            >
              {label}
            </button>
          ))}
        {!history && ticket.status !== "READY" && (
          <button
            type="button"
            className={btnGhost}
            onClick={() => onRush(ticket)}
          >
            {isRush ? "Normal" : "Rush"}
          </button>
        )}
        {(history || ticket.status === "READY") &&
          ticket.status !== "CANCELLED" && (
            <button
              type="button"
              className={btnGhost}
              onClick={() => onRecall(ticket)}
            >
              Recall
            </button>
          )}
        {onRemake && ticket.status !== "CANCELLED" && ticket.status !== "NEW" && (
          <button
            type="button"
            className={btnGhost}
            onClick={() => onRemake(ticket)}
          >
            Remake
          </button>
        )}
        {onRecipe && (
          <button
            type="button"
            className={btnGhost}
            onClick={() => onRecipe(ticket)}
          >
            Recipe
          </button>
        )}
        <button
          type="button"
          className={`${btnGhost} ml-auto`}
          onClick={() => onPrint(ticket)}
        >
          Print
        </button>
      </footer>
    </article>
  );
}
