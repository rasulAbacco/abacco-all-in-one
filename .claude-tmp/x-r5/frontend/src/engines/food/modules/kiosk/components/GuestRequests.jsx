import { useState } from 'react';
import { useBusinessEvents } from '../../../../../shared/hooks/useSocket.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';

/**
 * Staff side of table QR: "call waiter" / "ask for the bill" from a guest's phone appear here in real time
 * (food.table.request events) until someone dismisses them.
 */
export function GuestRequests() {
  const [items, setItems] = useState([]);
  useBusinessEvents((e) => {
    const p = e.payload || {};
    setItems((cur) => [{ id: e.id || `${p.tableId}-${Date.now()}`, ...p, at: new Date() }, ...cur.filter((x) => !(x.tableId === p.tableId && x.kind === p.kind))].slice(0, 6));
  }, ['food.table.request']);
  if (!items.length) return null;
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="status" aria-label="Guest requests">
      {items.map((r) => (
        <div key={r.id} className="flex items-center gap-2 rounded-lg bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900 shadow-sm dark:bg-amber-500/20 dark:text-amber-200">
          <Icon name={r.kind === 'bill' ? 'receipt' : 'bell'} />
          Table {r.tableName}: {r.kind === 'bill' ? 'asked for the bill' : 'called a waiter'}
          <span className="text-xs font-normal opacity-70">{r.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setItems((cur) => cur.filter((x) => x.id !== r.id))} className="ml-1 rounded px-1 hover:bg-black/10"><Icon name="x" className="h-3.5 w-3.5" /></button>
        </div>
      ))}
    </div>
  );
}

/** Small badge for kiosk / QR orders on Table View cards. */
export function SelfOrderBadge({ order }) {
  const so = order.selfOrder || (order.channel === 'qr' ? { source: 'qr' } : order.channel === 'kiosk' ? { source: 'kiosk' } : null);
  if (!so) return null;
  const badge = (
    <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300" title={so.device ? `From ${so.device}` : undefined}>
      {so.source === 'qr' ? 'Table QR' : 'Kiosk'}{so.tent ? ` · Tent ${so.tent}` : ''}
    </span>
  );
  if (!so.upiClaimed) return badge;
  // The guest says they paid by UPI on the kiosk QR: check the money arrived, then take the payment as UPI.
  return (
    <>
      {badge}
      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200" title="The guest says they paid by UPI. Check your UPI app, then take the payment on the POS.">UPI paid? Check</span>
    </>
  );
}
