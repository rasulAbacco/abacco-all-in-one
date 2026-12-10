import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { ErrorText, Spinner } from '../../../../../shared/ui/index.jsx';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { minutesSince } from '../../../../../shared/utils/format.js';
import { KDSLayout } from '../../../../../layouts/KDSLayout.jsx';
import { useCallAgain, useCollected, useMarkReady, usePickupBoard, useRecall } from '../hooks/usePickup.js';

const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50';
const TYPE = { TAKEAWAY: 'To go', DINE_IN: 'Eat in', PICKUP: 'Pickup', COUNTER: 'Counter' };

function OrderCard({ o, variant = 'preparing', actions, highlight }) {
  const tone = variant === 'ready' ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-500/50 dark:bg-emerald-500/10' : variant === 'collected' ? 'border-slate-200 bg-slate-50 opacity-70 dark:border-slate-700 dark:bg-slate-800/60' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800';
  return (
    <article className={`rounded-xl border p-3 ${tone} ${highlight ? 'ring-4 ring-amber-400' : ''}`} aria-label={`Order ${o.callNumber}`}>
      <header className="flex items-baseline justify-between gap-2">
        <h3 className="text-3xl font-black tabular-nums">#{o.callNumber}<span className="ml-2 text-base font-semibold">{o.name || ''}</span></h3>
        <span className="text-right text-xs text-slate-500 dark:text-slate-400">{TYPE[o.orderType] || o.orderType}{o.channel === 'kiosk' ? ' · Kiosk' : ''}<br />{o.orderNumber} · {minutesSince(variant === 'ready' ? o.readyAt || o.sentAt : o.sentAt)} min</span>
      </header>
      <ul className="mt-1 text-sm">{o.items.map((i, k) => <li key={k}><b className="text-amber-600 dark:text-amber-300">{i.quantity}×</b> {i.name}{i.modifiers.length ? <span className="text-xs text-slate-500 dark:text-slate-400"> · {i.modifiers.join(', ')}</span> : null}</li>)}</ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {o.status !== 'PAID' && <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">Not paid</span>}
        {o.calls > 0 && <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:text-sky-200">Called {o.calls + 1}×</span>}
        <div className="ml-auto flex flex-wrap gap-2">{actions}</div>
      </div>
    </article>
  );
}

/**
 * Staff pickup counter: today's numbered orders in three columns. Preparing → "Ready" (bumps the kitchen tickets, or
 * marks the order ready when the business has no kitchen screen); Ready → "Call again" (the customer screen chimes
 * and speaks the number once more), "Collected" (handed over; leaves the screen) or back to preparing.
 */
export function PickupCounterPage() {
  const { can } = useAuth();
  const q = usePickupBoard();
  const ready = useMarkReady(); const call = useCallAgain(); const collect = useCollected(); const recall = useRecall();
  const [find, setFind] = useState('');
  const board = q.data || { preparing: [], ready: [], collected: [] };
  const canBump = can('food.pickup.manage') || can('food.kds.update');
  const canHand = canBump || can('orders.order.create');
  const busy = ready.isPending || call.isPending || collect.isPending || recall.isPending;
  const hit = useMemo(() => (find.trim() ? Number(find.trim()) : null), [find]);
  const col = (title, rows, dot, render) => (
    <section className="min-h-[60vh] rounded-xl bg-slate-200/70 p-2 dark:bg-slate-950/40" aria-label={title}>
      <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold"><span className={`h-2.5 w-2.5 rounded-full ${dot}`} />{title}<span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{rows.length}</span></h2>
      <div className="grid gap-2">{rows.map(render)}{!rows.length && <p className="px-1 py-6 text-center text-sm text-slate-500">None</p>}</div>
    </section>
  );
  const link = 'inline-flex items-center gap-1 rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700';
  return (
    <KDSLayout title="Pickup counter" actions={<>
      <input aria-label="Find order number" inputMode="numeric" placeholder="Order #" value={find} onChange={(e) => setFind(e.target.value.replace(/\D/g, '').slice(0, 4))} className="h-9 w-24 rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-800" />
      <a className={link} href="/pickup" target="_blank" rel="noreferrer"><Icon name="monitor" className="h-4 w-4" />Customer screen</a>
      <Link className={link} to="/kitchen">Kitchen display</Link>
      <Link className={link} to="/pos">POS</Link>
    </>}>
      <ErrorText error={q.error || ready.error || call.error || collect.error || recall.error} />
      {q.isLoading ? <Spinner /> : (
        <div className="grid gap-3 md:grid-cols-3">
          {col('Preparing', board.preparing, 'bg-amber-400', (o) => (
            <OrderCard key={o.orderId} o={o} highlight={hit === o.callNumber} actions={canBump && (
              <button type="button" disabled={busy} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`} onClick={() => ready.mutate(o.orderId)}><Icon name="check" />Ready</button>
            )} />
          ))}
          {col('Ready to collect', board.ready, 'bg-emerald-400', (o) => (
            <OrderCard key={o.orderId} o={o} variant="ready" highlight={hit === o.callNumber} actions={<>
              {canBump && <button type="button" disabled={busy} className={`${btn} bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-slate-700 dark:text-white`} aria-label={`Back to preparing ${o.callNumber}`} title="Back to preparing" onClick={() => recall.mutate(o.orderId)}><Icon name="undo" /></button>}
              {canHand && <button type="button" disabled={busy} className={`${btn} bg-sky-600 text-white hover:bg-sky-500`} onClick={() => call.mutate(o.orderId)}><Icon name="megaphone" />Call again</button>}
              {canHand && <button type="button" disabled={busy} className={`${btn} bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900`} onClick={() => collect.mutate(o.orderId)}><Icon name="handover" />Collected</button>}
            </>} />
          ))}
          {col('Collected', board.collected, 'bg-slate-400', (o) => <OrderCard key={o.orderId} o={o} variant="collected" highlight={hit === o.callNumber} />)}
        </div>
      )}
    </KDSLayout>
  );
}
