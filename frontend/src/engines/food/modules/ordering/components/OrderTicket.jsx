import { money } from '../../../../../shared/utils/format.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';

const KS = { sent: 'sent', accepted: 'accepted', preparing: 'cooking', ready: 'ready', served: 'served', cancelled: 'cancelled' };
const groupLabel = (l) => `${l.seat ? `Seat ${l.seat}` : 'Table'}${l.course ? ` · course ${l.course}` : ''}`;
const chip = 'ml-1 inline-block rounded px-1 align-middle text-[10px] font-medium';
const qtyBtn = 'grid h-6 w-6 place-items-center rounded border border-slate-300 text-sm leading-none hover:bg-white dark:border-white/15 dark:hover:bg-white/10';

/**
 * The ticket: saved lines (grouped by seat/course, with kitchen status, comp and void actions) followed by the
 * draft (highlighted, editable, not yet on the bill).
 */
export function OrderTicket({ order, draft, currency, can, emptyText, onDraftChange, onDraftRemove, onComp, onUncomp, onVoid }) {
  const saved = (order?.lines || []).filter((l) => l.status === 'ACTIVE');
  let lastGroup = null;
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto text-[13px]">
      {saved.map((l) => {
        const g = groupLabel(l);
        const head = g !== lastGroup ? <li key={`h-${l.id}`} className="bg-slate-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">{g}</li> : null;
        lastGroup = g;
        return [head, (
          <li key={l.id} className="border-b border-slate-100 px-3 py-1.5 text-slate-700 dark:border-white/5 dark:text-slate-200">
            <div className="flex justify-between gap-2">
              <span><b className="font-semibold tabular-nums">{Number(l.quantity)}</b> × {l.name}{l.kitchenStatus && <span className={`${chip} bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300`}>{KS[l.kitchenStatus] || l.kitchenStatus}</span>}{!l.sentAt && <span className={`${chip} bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300`}>held</span>}</span>
              <span className="tabular-nums">{l.compReason ? <s className="text-slate-400">{money(l.unitPriceCents * Number(l.quantity), currency)}</s> : money(l.totalCents, currency)}</span>
            </div>
            {l.modifiers?.length > 0 && <div className="text-[11px] text-slate-500 dark:text-slate-400">+ {l.modifiers.map((m) => m.name).join(', ')}</div>}
            {l.notes && <div className="text-[11px] italic text-slate-500 dark:text-slate-400">“{l.notes}”</div>}
            {l.compReason && <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Comped: {l.compReason}</div>}
            {order.paidCents === 0 && (
              <div className="mt-0.5 flex gap-3 text-[11px]">
                {l.compReason ? <button type="button" className="text-slate-500 dark:text-slate-400 hover:underline" onClick={() => onUncomp(l)}>Remove comp</button>
                  : (can('orders.line.comp') || can('orders.discount.apply')) && <button type="button" className="text-emerald-700 hover:underline dark:text-emerald-400" onClick={() => onComp(l)}>Comp</button>}
                <button type="button" className="text-red-600 hover:underline dark:text-red-400" onClick={() => onVoid(l)}>Void</button>
              </div>
            )}
          </li>
        )];
      })}
      {draft.map((d) => (
        <li key={d.key} data-draft className="border-b border-l-2 border-b-slate-100 border-l-[var(--brand)] bg-[var(--brand)]/[0.06] px-3 py-1.5 dark:border-b-white/5">
          <div className="flex justify-between gap-2"><span className="font-semibold">{d.name}</span><span className="tabular-nums">{money((d.priceCents + d.modifiersCents) * d.quantity, currency)}</span></div>
          {(d.seat || d.course || d.modNames.length > 0) && <div className="text-[11px] text-slate-500 dark:text-slate-400">{d.seat ? `Seat ${d.seat}` : 'Table'}{d.course ? ` · course ${d.course}` : ''}{d.modNames.length > 0 ? ` · + ${d.modNames.join(', ')}` : ''}</div>}
          <div className="mt-1 flex items-center gap-1.5">
            <button type="button" className={qtyBtn} aria-label="Less" onClick={() => onDraftChange(d.key, { quantity: d.quantity - 1 })}>−</button>
            <span className="w-5 text-center font-semibold tabular-nums">{d.quantity}</span>
            <button type="button" className={qtyBtn} aria-label="More" onClick={() => onDraftChange(d.key, { quantity: d.quantity + 1 })}>+</button>
            <input className="h-6 min-w-0 flex-1 rounded border border-slate-200 bg-white px-2 text-[11px] dark:border-white/10 dark:bg-white/5" placeholder="Kitchen note" maxLength={300} value={d.notes} onChange={(e) => onDraftChange(d.key, { notes: e.target.value })} />
            <button type="button" className="grid h-6 w-6 place-items-center rounded text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10" aria-label="Remove item" onClick={() => onDraftRemove(d.key)}><Icon name="x" className="h-3.5 w-3.5" /></button>
          </div>
        </li>
      ))}
      {!saved.length && !draft.length && <li className="p-8 text-center text-[13px] text-slate-400">{emptyText}</li>}
    </ul>
  );
}
